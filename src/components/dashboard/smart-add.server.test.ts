import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ExtractPaymentSchema,
  GEMINI_DEFAULT_MODEL,
  SMART_ADD_DAILY_LIMIT,
  SMART_ADD_MODEL,
  extractPayment,
  scanBill,
} from '@/components/dashboard/smart-add.server'
import type { DashboardSession } from '@/components/dashboard/dashboard.server'

const NOW = new Date('2026-10-19T15:00:00.000Z')
const session: DashboardSession = { user: { id: 'user-1', emailVerified: true } }
const textInput = { text: 'Hydro One bill. Amount due $84.20 by Nov 3.', today: '2026-10-19' }

const fakeDb = (used = 0) => {
  const count = vi.fn().mockResolvedValue(used)
  const create = vi.fn().mockResolvedValue({})
  return { count, create, db: { ai_request: { count, create } } as never }
}

/** A Messages API response whose tool call carries `input`. */
const claudeReply = (input: unknown) =>
  vi.fn().mockResolvedValue(
    Response.json({
      content: [{ type: 'tool_use', id: 'toolu_1', name: 'record_payment', input }],
    }),
  )

const sentBody = (fetchFn: ReturnType<typeof vi.fn>) =>
  JSON.parse(fetchFn.mock.calls[0][1].body as string)

// A GEMINI_API_KEY in the environment would send these tests to Gemini
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', '')
  vi.stubEnv('ANTHROPIC_API_KEY', '')
})
afterEach(() => {
  vi.unstubAllEnvs()
})

describe('extractPayment', () => {
  it('rejects an unverified user before touching the database or Claude', async () => {
    const { db, count } = fakeDb()
    const fetchFn = claudeReply({ found: true })
    await expect(
      extractPayment(db, { user: { id: 'user-1', emailVerified: false } }, textInput, {
        anthropicApiKey: 'key',
        fetchFn,
      }),
    ).rejects.toThrow('Unauthorized')
    expect(count).not.toHaveBeenCalled()
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('says Smart add is unavailable when no API key is configured', async () => {
    const { db, create } = fakeDb()
    const fetchFn = claudeReply({ found: true })
    const result = await extractPayment(db, session, textInput, { anthropicApiKey: '', fetchFn })
    expect(result).toEqual({ success: false, error: "Smart add isn't available right now." })
    expect(create).not.toHaveBeenCalled()
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('stops at the daily limit, counting the last 24 hours', async () => {
    const { db, count, create } = fakeDb(SMART_ADD_DAILY_LIMIT)
    const fetchFn = claudeReply({ found: true })

    const result = await extractPayment(db, session, textInput, { anthropicApiKey: 'key', fetchFn, now: NOW })

    expect(count).toHaveBeenCalledWith({
      where: { userId: 'user-1', createdAt: { gt: new Date('2026-10-18T15:00:00.000Z') } },
    })
    expect(result).toEqual({
      success: false,
      error: `You've used Smart add ${SMART_ADD_DAILY_LIMIT} times in the last 24 hours. Please try again later.`,
    })
    expect(create).not.toHaveBeenCalled()
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('records the request, then asks Claude with a forced tool call', async () => {
    const { db, create } = fakeDb(SMART_ADD_DAILY_LIMIT - 1)
    const fetchFn = claudeReply({ found: false })

    await extractPayment(db, session, textInput, { anthropicApiKey: 'secret-key', fetchFn, now: NOW })

    expect(create).toHaveBeenCalledWith({ data: { userId: 'user-1' } })
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers).toMatchObject({ 'x-api-key': 'secret-key', 'anthropic-version': '2023-06-01' })
    const body = sentBody(fetchFn)
    expect(body.model).toBe(SMART_ADD_MODEL)
    expect(body.tool_choice).toEqual({ type: 'tool', name: 'record_payment' })
    expect(body.system).toContain('Today is 2026-10-19')
    expect(body.messages[0].content[0]).toEqual({
      type: 'text',
      text: `<document>\n${textInput.text}\n</document>`,
    })
  })

  it.each([
    ['image/png', 'image'],
    ['application/pdf', 'document'],
  ] as const)('sends a %s file as a base64 %s block', async (mediaType, blockType) => {
    const { db } = fakeDb()
    const fetchFn = claudeReply({ found: false })

    await extractPayment(
      db,
      session,
      { file: { mediaType, data: 'QUJD' }, today: '2026-10-19' },
      { anthropicApiKey: 'key', fetchFn },
    )

    expect(sentBody(fetchFn).messages[0].content[0]).toEqual({
      type: blockType,
      source: { type: 'base64', media_type: mediaType, data: 'QUJD' },
    })
  })

  it('returns the fields Claude found, dropping ones that are not valid', async () => {
    const { db } = fakeDb()
    const fetchFn = claudeReply({
      found: true,
      type: 'recurring_bill',
      name: `  Hydro One ${'x'.repeat(200)}`,
      provider: 'Hydro One',
      amount: 84.2,
      dueDate: '2026-11-03',
      minimumPayment: -5, // not a valid amount: dropped
      category: 'Utilities',
      frequency: 'weekly', // not one of ours: dropped
    })

    const result = await extractPayment(db, session, textInput, { anthropicApiKey: 'key', fetchFn })

    expect(result.success).toBe(true)
    expect(result.payment).toEqual({
      type: 'recurring_bill',
      name: `Hydro One ${'x'.repeat(90)}`,
      provider: 'Hydro One',
      amount: 84.2,
      dueDate: '2026-11-03',
      category: 'Utilities',
    })
  })

  it.each([
    ['says it is not a bill', { found: false }],
    ['returns a malformed tool call', { amount: 5 }],
  ])('returns an error when Claude %s', async (_label, input) => {
    const { db } = fakeDb()
    const result = await extractPayment(db, session, textInput, {
      anthropicApiKey: 'key',
      fetchFn: claudeReply(input),
    })
    expect(result).toEqual({
      success: false,
      error: "Couldn't find a payment in that. Try a clearer photo, or paste the text.",
    })
  })

  it('throws when the API call fails, so the error reaches Sentry', async () => {
    const { db } = fakeDb()
    const fetchFn = vi.fn().mockResolvedValue(new Response('invalid x-api-key', { status: 401 }))
    await expect(
      extractPayment(db, session, textInput, { anthropicApiKey: 'bad', fetchFn }),
    ).rejects.toThrow('Anthropic API 401: invalid x-api-key')
  })
})

describe('ExtractPaymentSchema', () => {
  const file = { mediaType: 'image/jpeg', data: 'QUJD' }

  it.each([
    ['text', { text: 'A bill' }],
    ['a file', { file }],
  ])('accepts %s with a calendar day', (_label, input) => {
    expect(ExtractPaymentSchema.safeParse({ ...input, today: '2026-10-19' }).success).toBe(true)
  })

  it.each([
    ['both text and a file', { text: 'A bill', file, today: '2026-10-19' }],
    ['neither', { today: '2026-10-19' }],
    ['blank text', { text: '   ', today: '2026-10-19' }],
    ['a file type Claude cannot read', { file: { ...file, mediaType: 'image/heic' }, today: '2026-10-19' }],
    ['a file over the size limit', { file: { ...file, data: 'A'.repeat(6_000_000) }, today: '2026-10-19' }],
    ['a missing day', { text: 'A bill' }],
  ])('rejects %s', (_label, input) => {
    expect(ExtractPaymentSchema.safeParse(input).success).toBe(false)
  })
})

/** A generateContent response whose JSON answer is `answer`. */
const geminiReply = (answer: unknown) =>
  vi.fn().mockResolvedValue(
    Response.json({
      candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(answer) }] } }],
    }),
  )

describe('extractPayment with Gemini', () => {
  it('asks Gemini for JSON in the payment schema when its key is set', async () => {
    const { db, create } = fakeDb()
    const fetchFn = geminiReply({ found: false })

    await extractPayment(db, session, textInput, { geminiApiKey: 'gemini-key', fetchFn, now: NOW })

    expect(create).toHaveBeenCalledWith({ data: { userId: 'user-1' } })
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_DEFAULT_MODEL}:generateContent`,
    )
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'gemini-key' })
    const body = sentBody(fetchFn)
    expect(body.systemInstruction.parts[0].text).toContain('Today is 2026-10-19')
    expect(body.contents[0].parts[0]).toEqual({ text: `<document>\n${textInput.text}\n</document>` })
    expect(body.generationConfig.responseMimeType).toBe('application/json')
    expect(body.generationConfig.responseSchema).toMatchObject({
      type: 'OBJECT',
      required: ['found'],
      properties: {
        found: { type: 'BOOLEAN' },
        type: { type: 'STRING', enum: ['credit_card', 'loan', 'recurring_bill'] },
        amount: { type: 'NUMBER' },
      },
    })
  })

  it('uses the model it is given', async () => {
    const { db } = fakeDb()
    const fetchFn = geminiReply({ found: false })
    await extractPayment(db, session, textInput, {
      geminiApiKey: 'key',
      geminiModel: 'gemini-9-flash',
      fetchFn,
    })
    expect(fetchFn.mock.calls[0][0]).toContain('/models/gemini-9-flash:generateContent')
  })

  it('is used instead of Claude when both keys are set', async () => {
    const { db } = fakeDb()
    const fetchFn = geminiReply({ found: false })
    await extractPayment(db, session, textInput, {
      geminiApiKey: 'gemini-key',
      anthropicApiKey: 'anthropic-key',
      fetchFn,
    })
    expect(fetchFn.mock.calls[0][0]).toContain('generativelanguage.googleapis.com')
  })

  it.each(['image/jpeg', 'application/pdf'] as const)(
    'sends a %s file as inline data',
    async (mediaType) => {
      const { db } = fakeDb()
      const fetchFn = geminiReply({ found: false })
      await extractPayment(
        db,
        session,
        { file: { mediaType, data: 'QUJD' }, today: '2026-10-19' },
        { geminiApiKey: 'key', fetchFn },
      )
      expect(sentBody(fetchFn).contents[0].parts[0]).toEqual({
        inlineData: { mimeType: mediaType, data: 'QUJD' },
      })
    },
  )

  it('returns the payment from the JSON answer, skipping thought parts', async () => {
    const { db } = fakeDb()
    const fetchFn = vi.fn().mockResolvedValue(
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                { text: 'Looking for the due date…', thought: true },
                {
                  text: JSON.stringify({
                    found: true,
                    type: 'loan',
                    name: 'Home loan EMI',
                    provider: 'HDFC Bank ••••1234',
                    amount: 24500,
                    dueDate: '2026-11-05',
                    remainingBalance: 1850000,
                    autoPay: true,
                  }),
                },
              ],
            },
          },
        ],
      }),
    )

    const result = await extractPayment(db, session, textInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toEqual({
      success: true,
      payment: {
        type: 'loan',
        name: 'Home loan EMI',
        provider: 'HDFC Bank ••••1234',
        amount: 24500,
        dueDate: '2026-11-05',
        remainingBalance: 1850000,
        autoPay: true,
        category: undefined,
      },
    })
  })

  it.each([
    ['says it is not a bill', { candidates: [{ content: { parts: [{ text: '{"found":false}' }] } }] }],
    ['answers with something that is not JSON', { candidates: [{ content: { parts: [{ text: 'Sorry' }] } }] }],
    ['blocks the prompt', { promptFeedback: { blockReason: 'SAFETY' } }],
  ])('returns an error when Gemini %s', async (_label, reply) => {
    const { db } = fakeDb()
    const result = await extractPayment(db, session, textInput, {
      geminiApiKey: 'key',
      fetchFn: vi.fn().mockResolvedValue(Response.json(reply)),
    })
    expect(result).toEqual({
      success: false,
      error: "Couldn't find a payment in that. Try a clearer photo, or paste the text.",
    })
  })

  it('throws when the API call fails, so the error reaches Sentry', async () => {
    const { db } = fakeDb()
    const fetchFn = vi.fn().mockResolvedValue(new Response('API key not valid', { status: 400 }))
    await expect(
      extractPayment(db, session, textInput, { geminiApiKey: 'bad', fetchFn }),
    ).rejects.toThrow('Gemini API 400: API key not valid')
  })
})

describe('scanBill', () => {
  const fileInput = { file: { mediaType: 'image/jpeg' as const, data: 'QUJD' }, today: '2026-10-19' }

  const scanDb = (used = 0) => {
    const tables = {
      ai_request: { count: vi.fn().mockResolvedValue(used), create: vi.fn().mockResolvedValue({}) },
      credit_card: { create: vi.fn().mockResolvedValue({}) },
      loan: { create: vi.fn().mockResolvedValue({}) },
      recurring_bill: { create: vi.fn().mockResolvedValue({}) },
    }
    return { ...tables, db: tables as never }
  }

  it('saves a payment that has everything it needs', async () => {
    const { db, loan } = scanDb()
    const fetchFn = geminiReply({
      found: true,
      type: 'loan',
      name: 'Car loan EMI',
      provider: 'ICICI Bank',
      amount: 12000,
      dueDate: '2026-11-07',
      remainingBalance: 300000,
      autoPay: true,
    })

    const result = await scanBill(db, session, fileInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toMatchObject({ success: true, saved: true, payment: { name: 'Car loan EMI' } })
    expect(loan.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        name: 'Car loan EMI',
        provider: 'ICICI Bank',
        monthlyPayment: 12000,
        nextPayment: new Date('2026-11-07T00:00:00.000Z'),
        remainingBalance: 300000,
        autoPay: true,
      }),
    })
  })

  it('names the payment after the company when the bill shows only that', async () => {
    const { db, recurring_bill } = scanDb()
    const fetchFn = geminiReply({
      found: true,
      type: 'recurring_bill',
      provider: 'Hydro One',
      amount: 84.2,
      dueDate: '2026-11-03',
    })

    const result = await scanBill(db, session, fileInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toMatchObject({ saved: true, payment: { name: 'Hydro One', provider: 'Hydro One' } })
    expect(recurring_bill.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: 'Hydro One', provider: 'Hydro One', amount: 84.2 }),
    })
  })

  it.each([
    ['type', { name: 'Hydro', amount: 84.2, dueDate: '2026-11-03' }],
    ['amount', { type: 'recurring_bill', name: 'Hydro', dueDate: '2026-11-03' }],
    ['due date', { type: 'recurring_bill', name: 'Hydro', amount: 84.2 }],
    ['name and company', { type: 'recurring_bill', amount: 84.2, dueDate: '2026-11-03' }],
  ])('saves nothing and returns what it read when the %s is missing', async (_label, answer) => {
    const { db, credit_card, loan, recurring_bill } = scanDb()
    const fetchFn = geminiReply({ found: true, ...answer })

    const result = await scanBill(db, session, fileInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toMatchObject({ success: true, saved: false, payment: answer })
    expect(credit_card.create).not.toHaveBeenCalled()
    expect(loan.create).not.toHaveBeenCalled()
    expect(recurring_bill.create).not.toHaveBeenCalled()
  })

  it('fills in the name from the company for the form too', async () => {
    const { db } = scanDb()
    const fetchFn = geminiReply({ found: true, type: 'recurring_bill', provider: 'Rogers', dueDate: '2026-11-12' })

    const result = await scanBill(db, session, fileInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toMatchObject({ saved: false, payment: { name: 'Rogers', provider: 'Rogers' } })
  })

  it('returns what it read, unsaved, when saving fails', async () => {
    const { db, credit_card } = scanDb()
    credit_card.create.mockRejectedValue(new Error('connection lost'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchFn = geminiReply({
      found: true,
      type: 'credit_card',
      name: 'Visa',
      provider: 'TD ••••4589',
      amount: 512.3,
      dueDate: '2026-11-20',
    })

    const result = await scanBill(db, session, fileInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toMatchObject({ success: true, saved: false, payment: { name: 'Visa' } })
  })

  it('passes on an error from reading the bill', async () => {
    const { db } = scanDb(SMART_ADD_DAILY_LIMIT)
    const fetchFn = geminiReply({ found: true })

    const result = await scanBill(db, session, fileInput, { geminiApiKey: 'key', fetchFn })

    expect(result).toEqual({
      success: false,
      saved: false,
      error: `You've used Smart add ${SMART_ADD_DAILY_LIMIT} times in the last 24 hours. Please try again later.`,
    })
    expect(fetchFn).not.toHaveBeenCalled()
  })
})
