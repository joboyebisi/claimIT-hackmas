// Deepgram Sprites Connector Client (Deepgram Startup Program Partner Prize)
// Matches the exact `superfly/sprites-connectors` Deepgram connector specification:
// - POST /v1/listen?model=nova-3  (Voice-to-Expense Speech Recognition)
// - POST /v1/speak?model=aura-2-thalia-en&encoding=linear16&container=wav  (Spoken Executive Approval Briefs)
// Zero Deepgram API keys ever touch the Sprite!

export class DeepgramConnector {
  constructor(gateway) {
    this.gateway = gateway;
  }

  /**
   * Transcribes prerecorded voice audio (or demo audio URL / browser WebM bytes) via Deepgram Nova-3.
   */
  async transcribeAudio({ audioBuffer = null, mimeType = 'audio/webm', fallbackTranscript = '' } = {}) {
    const hasAudio = Buffer.isBuffer(audioBuffer) && audioBuffer.length > 0;
    const cleanFallback = String(fallbackTranscript ?? '').trim();
    // If the user supplied a typed transcript with no binary audio, preserve their exact words without transcribing a sample file
    if (!hasAudio && cleanFallback) {
      return {
        ok: true,
        mode: this.gateway.statusCache.get('deepgram')?.mode || 'SANDBOX_SIM',
        model: 'nova-3',
        transcript: cleanFallback,
        confidence: 1.0,
        trace: null
      };
    }

    const res = await this.gateway.call(
      'deepgram',
      {
        method: 'POST',
        path: '/v1/listen?model=nova-3&smart_format=true&punctuate=true',
        headers: { 'Content-Type': hasAudio ? mimeType : 'application/json' },
        body: hasAudio
          ? audioBuffer
          : JSON.stringify({ url: 'https://static.deepgram.com/examples/Bueller-Life-moves-pretty-fast.wav' }),
        summary: 'Deepgram Nova-3 voice-to-expense transcription (POST /v1/listen)'
      },
      async () => ({
        metadata: { request_id: 'dg_sim_nova3', duration: 4.8, model: 'nova-3' },
        results: {
          channels: [{
            alternatives: [{
              confidence: 0.986,
              transcript: fallbackTranscript || 'I just paid 68 pounds 50 at Dishoom Edinburgh for a client dinner with Samira Patel, split 60 percent UKRI grant and 40 percent engineering.'
            }]
          }]
        }
      })
    );

    const alt = res.data?.results?.channels?.[0]?.alternatives?.[0];
    return {
      ok: true,
      mode: res.mode,
      model: 'nova-3',
      transcript: alt?.transcript ?? fallbackTranscript ?? '',
      confidence: alt?.confidence ?? 0.95,
      trace: res.trace
    };
  }

  /**
   * Synthesizes a 20-second Spoken Executive Approval Brief via Deepgram Aura-2 TTS.
   * Returns base64 WAV audio when live via Deepgram Gateway, or browser-playable speech script in Sandbox mode.
   */
  async synthesizeBrief(text) {
    const cleanText = String(text ?? '').slice(0, 1200);
    const res = await this.gateway.call(
      'deepgram',
      {
        method: 'POST',
        path: '/v1/speak?model=aura-2-thalia-en&encoding=linear16&container=wav',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText }),
        parseAs: 'buffer',
        summary: 'Deepgram Aura-2 spoken Executive Approval Brief (POST /v1/speak)'
      },
      async () => null
    );

    const isAudioBuffer = Buffer.isBuffer(res.data) && res.data.length > 44;
    return {
      ok: true,
      mode: res.mode,
      model: 'aura-2-thalia-en',
      script: cleanText,
      audioBase64: isAudioBuffer ? res.data.toString('base64') : null,
      mimeType: isAudioBuffer ? 'audio/wav' : null,
      useBrowserTtsFallback: !isAudioBuffer,
      trace: res.trace
    };
  }
}
