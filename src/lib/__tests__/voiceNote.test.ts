import { describe, it, expect } from 'vitest'
import { NO_SPEECH_MESSAGE, SAVE_FAILED_MESSAGE, uploadErrorKind, uploadErrorMessage } from '../voiceNote'

describe('uploadErrorMessage', () => {
  it('maps no_speech to the no-speech message', () => {
    expect(uploadErrorKind(422, { error: 'no_speech' })).toBe('no_speech')
    expect(uploadErrorMessage(422, { error: 'no_speech' })).toBe(NO_SPEECH_MESSAGE)
  })

  it('maps every other failure to "couldn\'t save"', () => {
    expect(uploadErrorMessage(504, { error: 'timeout' })).toBe(SAVE_FAILED_MESSAGE)
    expect(uploadErrorMessage(502, { error: 'transcription_failed' })).toBe(SAVE_FAILED_MESSAGE)
    expect(uploadErrorMessage(500, { error: 'server_error' })).toBe(SAVE_FAILED_MESSAGE)
    expect(uploadErrorMessage(401, { error: 'Invalid authentication token' })).toBe(SAVE_FAILED_MESSAGE)
  })

  it('treats a non-JSON body and a network error as "couldn\'t save"', () => {
    expect(uploadErrorMessage(504, null)).toBe(SAVE_FAILED_MESSAGE)
    expect(uploadErrorMessage(0, null)).toBe(SAVE_FAILED_MESSAGE)
    expect(uploadErrorMessage(200, 'not an object')).toBe(SAVE_FAILED_MESSAGE)
  })

  it('needs both the 422 status and the no_speech code', () => {
    expect(uploadErrorKind(500, { error: 'no_speech' })).toBe('save_failed')
    expect(uploadErrorKind(422, { error: 'other' })).toBe('save_failed')
  })
})
