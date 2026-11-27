import { describe, it, expect } from 'vitest'
import {
  MIC_DENIED_MESSAGE,
  MIC_FAILED_MESSAGE,
  micErrorMessage,
  NO_SPEECH_MESSAGE,
  popupVariant,
  SAVE_FAILED_MESSAGE,
  uploadErrorKind,
  uploadErrorMessage
} from '../voiceNote'

describe('popupVariant', () => {
  it('is first with no workouts', () => {
    expect(popupVariant([])).toBe('first')
    expect(popupVariant(null)).toBe('first')
    expect(popupVariant(undefined)).toBe('first')
  })

  it('is first when no workout has a voice note', () => {
    expect(popupVariant([{}, { voice_transcription: null }, { voice_transcription: '' }])).toBe('first')
  })

  it('is first when every transcript is a stored failure or empty', () => {
    expect(popupVariant([
      { voice_transcription: '[Voice note recorded at 11/2/2026, 7:14:03 PM] - Transcription failed: Upload failed' },
      { voice_transcription: '[No speech detected]' },
      { voice_transcription: '   ' }
    ])).toBe('first')
  })

  it('is normal once one workout has a real note', () => {
    expect(popupVariant([
      { voice_transcription: '[No speech detected]' },
      { voice_transcription: 'Main set was 10 by 100 free.' }
    ])).toBe('normal')
  })
})

describe('micErrorMessage', () => {
  it('says access is off when the browser refuses', () => {
    expect(micErrorMessage({ name: 'NotAllowedError' })).toBe(MIC_DENIED_MESSAGE)
    expect(micErrorMessage({ name: 'SecurityError' })).toBe(MIC_DENIED_MESSAGE)
    expect(micErrorMessage({ name: 'PermissionDeniedError' })).toBe(MIC_DENIED_MESSAGE)
  })

  it('says it could not start for anything else', () => {
    expect(micErrorMessage({ name: 'NotFoundError' })).toBe(MIC_FAILED_MESSAGE)
    expect(micErrorMessage({ name: 'NotReadableError' })).toBe(MIC_FAILED_MESSAGE)
    expect(micErrorMessage(new Error('boom'))).toBe(MIC_FAILED_MESSAGE)
    expect(micErrorMessage(null)).toBe(MIC_FAILED_MESSAGE)
    expect(micErrorMessage('string')).toBe(MIC_FAILED_MESSAGE)
  })
})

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
