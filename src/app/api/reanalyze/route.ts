import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import Anthropic from '@anthropic-ai/sdk'
import { PromptManager } from '@/lib/prompt-manager'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

// Process a transcript into the stored workout_analysis (same prompt and same
// stored shapes as the upload route - see /prompts/workout-processing/current.md).
// Never throws and never stores error text: a failure is { analysisType: 'fallback' }.
async function processWorkoutTranscript(transcript: string): Promise<Record<string, unknown>> {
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
    });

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

    // Parse request body
    const { workoutId, transcription } = await request.json()

    if (!workoutId || typeof transcription !== 'string') {
      return NextResponse.json({ error: 'Missing workoutId or transcription' }, { status: 400 })
    }

    // No speech: nothing is written.
    if (transcription.trim() === '' || transcription.trim() === '[No speech detected]') {
      return NextResponse.json({ error: 'no_speech' }, { status: 422 })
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

    const workoutAnalysis = await processWorkoutTranscript(transcription)

    // Update workout with corrected transcription and new analysis
    const { error: updateError } = await supabaseAdmin
      .from('workouts')
      .update({ 
        voice_transcription: transcription,
        workout_analysis: workoutAnalysis,
        updated_at: new Date().toISOString()
      })
      .eq('id', workoutId)

    if (updateError) {
      console.error('Failed to update workout with corrected analysis:', updateError)
      return NextResponse.json({ error: 'server_error' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      transcription: transcription,
      workoutAnalysis: workoutAnalysis,
      workoutId: workoutId
    })

  } catch (error) {
    console.error('Re-analysis API error:', error)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}
