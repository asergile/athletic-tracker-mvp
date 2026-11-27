import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import Anthropic from '@anthropic-ai/sdk'
import { PromptManager } from '@/lib/prompt-manager'

// Time budget (Phase 6a, Fluid compute on): the function may run 120s.
// Transcription polling stops 100s after the request started (504 timeout,
// nothing written), which leaves ~20s for the analysis (capped at 18s, no
// retries) and the database write. The client stops waiting at 125s.
export const maxDuration = 120
const TRANSCRIPTION_BUDGET_MS = 100_000
const POLL_INTERVAL_MS = 2_000
const ANALYSIS_TIMEOUT_MS = 18_000

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

class TranscriptionTimeout extends Error {}

// AssemblyAI transcription function. Polls every 2s until the deadline.
async function transcribeWithAssemblyAI(audioFile: File, deadline: number): Promise<string> {
  const ASSEMBLYAI_API_KEY = process.env.ASSEMBLYAI_API_KEY
  
  if (!ASSEMBLYAI_API_KEY) {
    throw new Error('AssemblyAI API key not configured')
  }

  // Step 1: Upload audio file to AssemblyAI
  const uploadResponse = await fetch('https://api.assemblyai.com/v2/upload', {
    method: 'POST',
    headers: {
      'authorization': ASSEMBLYAI_API_KEY,
    },
    body: audioFile
  })

  if (!uploadResponse.ok) {
    throw new Error(`Upload failed: ${uploadResponse.statusText}`)
  }

  const { upload_url } = await uploadResponse.json()

  // Step 2: Request transcription
  const transcriptResponse = await fetch('https://api.assemblyai.com/v2/transcript', {
    method: 'POST',
    headers: {
      'authorization': ASSEMBLYAI_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      audio_url: upload_url,
      // Optimize for short workout notes
      speech_model: 'best',
      punctuate: true,
      format_text: true,
    })
  })

  if (!transcriptResponse.ok) {
    throw new Error(`Transcription request failed: ${transcriptResponse.statusText}`)
  }

  const { id } = await transcriptResponse.json()

  // Step 3: Poll for completion (AssemblyAI is async)
  let transcriptData

  while (Date.now() < deadline) {
    const statusResponse = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
      headers: {
        'authorization': ASSEMBLYAI_API_KEY,
      }
    })

    if (!statusResponse.ok) {
      throw new Error(`Status check failed: ${statusResponse.statusText}`)
    }

    transcriptData = await statusResponse.json()

    if (transcriptData.status === 'completed') {
      return transcriptData.text || ''
    } else if (transcriptData.status === 'error') {
      throw new Error(`AssemblyAI transcript error: ${transcriptData.error}`)
    }

    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
  }

  throw new TranscriptionTimeout('Transcription did not finish in time')
}

// Process a transcript into the stored workout_analysis. Never throws and
// never stores error text: a failure is stored as { analysisType: 'fallback' }.
async function processWorkoutTranscript(transcript: string): Promise<Record<string, unknown>> {
  // Load prompt dynamically from the prompt management system
  let basePrompt: string;
  try {
    basePrompt = await PromptManager.loadPrompt('workout-processing');
  } catch (error) {
    console.error('Failed to load workout processing prompt:', error);
    return { analysisType: 'fallback' };
  }

  const WORKOUT_ANALYSIS_PROMPT = `${basePrompt}

TRANSCRIPT:
${transcript}`;

  try {
    const completion = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1500,
      temperature: 0.3,
      messages: [
        {
          role: "user",
          content: WORKOUT_ANALYSIS_PROMPT
        }
      ]
    }, { timeout: ANALYSIS_TIMEOUT_MS, maxRetries: 0 });

    const analysisText = completion.content[0]?.type === 'text' ? completion.content[0].text : '';

    // The prompt answers with exactly NO_WORKOUT_DETECTED when the note has no
    // connection to training. Store only the type and the transcript.
    if (analysisText.trim() === 'NO_WORKOUT_DETECTED') {
      return { analysisType: 'rejected', rawTranscript: transcript };
    }

    // An empty answer is a failed analysis, not an empty journal entry.
    if (analysisText.trim() === '') {
      return { analysisType: 'fallback' };
    }

    return {
      markdownAnalysis: analysisText,
      rawTranscript: transcript,
      analysisType: 'markdown_format'
    };
  } catch (error) {
    // Logged server-side only; no error text is stored or returned.
    console.error('LLM analysis failed:', error);
    return { analysisType: 'fallback' };
  }
}

export async function POST(request: NextRequest) {
  const transcriptionDeadline = Date.now() + TRANSCRIPTION_BUDGET_MS
  try {
    // Get auth token from header
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing or invalid authorization header' }, { status: 401 })
    }

    const token = authHeader.split('Bearer ')[1]
    
    // Verify user with Supabase
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
    if (authError || !user) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }

    // Parse form data
    const formData = await request.formData()
    const audioFile = formData.get('audio') as File
    const workoutId = formData.get('workoutId') as string

    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }

    if (!workoutId) {
      return NextResponse.json({ error: 'No workout ID provided' }, { status: 400 })
    }

    // File size check (AssemblyAI has a 5GB limit, but let's be reasonable)
    const maxSizeBytes = 50 * 1024 * 1024 // 50MB
    if (audioFile.size > maxSizeBytes) {
      return NextResponse.json({ error: 'Audio file too large (max 50MB)' }, { status: 400 })
    }

    // Verify workout belongs to user
    const { data: workout, error: workoutError } = await supabaseAdmin
      .from('workouts')
      .select('id, user_id')
      .eq('id', workoutId)
      .eq('user_id', user.id)
      .single()

    if (workoutError || !workout) {
      return NextResponse.json({ error: 'Workout not found or access denied' }, { status: 404 })
    }

    // Transcribe audio with AssemblyAI. On failure nothing is written.
    let transcription: string
    try {
      transcription = await transcribeWithAssemblyAI(audioFile, transcriptionDeadline)
    } catch (transcriptionError) {
      console.error('AssemblyAI transcription failed:', transcriptionError)
      if (transcriptionError instanceof TranscriptionTimeout) {
        return NextResponse.json({ error: 'timeout' }, { status: 504 })
      }
      return NextResponse.json({ error: 'transcription_failed' }, { status: 502 })
    }

    // No speech: nothing is written; the athlete records again.
    if (transcription.trim() === '' || transcription.trim() === '[No speech detected]') {
      return NextResponse.json({ error: 'no_speech' }, { status: 422 })
    }

    const workoutAnalysis = await processWorkoutTranscript(transcription)

    // Update workout with transcription and analysis
    const { error: updateError } = await supabaseAdmin
      .from('workouts')
      .update({ 
        voice_transcription: transcription,
        workout_analysis: workoutAnalysis,
        updated_at: new Date().toISOString()
      })
      .eq('id', workoutId)

    if (updateError) {
      console.error('Failed to update workout with transcription:', updateError)
      return NextResponse.json({ error: 'server_error' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      transcription: transcription,
      workoutAnalysis: workoutAnalysis,
      workoutId: workoutId,
      audioSize: audioFile.size,
      audioType: audioFile.type
    })

  } catch (error) {
    console.error('Upload API error:', error)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}
