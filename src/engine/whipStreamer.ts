/**
 * Kontrast Live Studio - Real WebRTC WHIP Broadcaster
 * Establishes real RTCPeerConnection sessions to WHIP (https://) ingest endpoints
 * using canvas.captureStream() + audioMixer.getMixedAudioStream(), and reads
 * real outbound-rtp byte/bitrate telemetry via RTCPeerConnection.getStats().
 */

import { AspectRatioFormat, StreamDestination } from '../types';
import { broadcastCompositor } from './compositor';
import { audioMixer } from './audioMixer';

export interface WhipSessionStats {
  destinationId: string;
  connectionState: RTCPeerConnectionState | 'failed';
  iceState: RTCIceConnectionState;
  bytesSent: number;
  bitrateKbps: number;
}

interface ActiveWhipSession {
  destinationId: string;
  pc: RTCPeerConnection;
  resourceUrl: string | null;
  bearerToken: string;
  stream: MediaStream;
  lastBytesSent: number;
  lastStatsTime: number;
}

class WhipStreamerEngine {
  private sessions = new Map<string, ActiveWhipSession>();

  public isWhipUrl(url: string): boolean {
    const trimmed = url.trim().toLowerCase();
    return trimmed.startsWith('https://') || trimmed.startsWith('http://');
  }

  public isActive(destinationId: string): boolean {
    return this.sessions.has(destinationId);
  }

  public async startSession(
    dest: StreamDestination,
    onStateChange?: (state: RTCPeerConnectionState) => void
  ): Promise<{ ok: boolean; error?: string }> {
    const url = dest.serverUrl.trim();
    if (!url) {
      return { ok: false, error: `${dest.name}: informe a URL de ingestão WebRTC WHIP (https://...).` };
    }

    if (!this.isWhipUrl(url)) {
      return {
        ok: false,
        error: `${dest.name}: o navegador não transmite RTMP/SRT direto sem servidor intermediário. Configure um endpoint WebRTC WHIP (https://..., ex.: MediaMTX / Cloudflare Stream).`,
      };
    }

    if (typeof RTCPeerConnection === 'undefined') {
      return { ok: false, error: 'WebRTC RTCPeerConnection indisponível neste navegador.' };
    }

    await this.stopSession(dest.id);

    const format: AspectRatioFormat = dest.targetFormat === 'vertical' ? 'vertical' : 'horizontal';
    const canvasStream = broadcastCompositor.getVirtualCameraStream(format);
    if (!canvasStream || canvasStream.getVideoTracks().length === 0) {
      return {
        ok: false,
        error: `${dest.name}: canvas de saída (${format === 'vertical' ? '9:16' : '16:9'}) indisponível para captura.`,
      };
    }

    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    const audioStream = audioMixer.getMixedAudioStream();
    if (audioStream && audioStream.getAudioTracks().length > 0) {
      tracks.push(...audioStream.getAudioTracks().map((t) => t.clone()));
    }

    const combinedStream = new MediaStream(tracks);
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    pc.onconnectionstatechange = () => {
      onStateChange?.(pc.connectionState);
    };

    try {
      for (const track of combinedStream.getTracks()) {
        const sender = pc.addTrack(track, combinedStream);
        if (track.kind === 'video' && dest.bitrateKbps > 0) {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = dest.bitrateKbps * 1000;
          params.encodings[0].maxFramerate = dest.fps || 30;
          try {
            await sender.setParameters(params);
          } catch {
            // Browser may not support all encoding parameters before negotiation
          }
        }
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Wait briefly for ICE gathering so SDP carries candidates
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') {
          resolve();
          return;
        }
        const timer = window.setTimeout(() => resolve(), 1200);
        const onGather = () => {
          if (pc.iceGatheringState === 'complete') {
            window.clearTimeout(timer);
            pc.removeEventListener('icegatheringstatechange', onGather);
            resolve();
          }
        };
        pc.addEventListener('icegatheringstatechange', onGather);
      });

      const localSdp = pc.localDescription?.sdp;
      if (!localSdp) {
        throw new Error('Falha ao gerar SDP WebRTC local.');
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/sdp',
      };
      const token = dest.streamKey.trim();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: localSdp,
      });

      if (!response.ok) {
        throw new Error(`Servidor WHIP respondeu HTTP ${response.status} (${response.statusText || 'erro'}).`);
      }

      const answerSdp = await response.text();
      if (!answerSdp.includes('v=')) {
        throw new Error('Resposta SDP inválida do servidor WHIP.');
      }

      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      const locHeader = response.headers.get('Location');
      const resourceUrl = locHeader ? new URL(locHeader, url).href : null;

      this.sessions.set(dest.id, {
        destinationId: dest.id,
        pc,
        resourceUrl,
        bearerToken: token,
        stream: combinedStream,
        lastBytesSent: 0,
        lastStatsTime: performance.now(),
      });

      return { ok: true };
    } catch (err) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
      combinedStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível negociar WebRTC WHIP com o servidor.';
      return { ok: false, error: `${dest.name}: ${msg}` };
    }
  }

  public async stopSession(destinationId: string): Promise<void> {
    const sess = this.sessions.get(destinationId);
    if (!sess) return;
    this.sessions.delete(destinationId);

    try {
      sess.pc.close();
    } catch {
      // Ignore
    }

    sess.stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore
      }
    });

    if (sess.resourceUrl) {
      try {
        const headers: Record<string, string> = {};
        if (sess.bearerToken) headers['Authorization'] = `Bearer ${sess.bearerToken}`;
        await fetch(sess.resourceUrl, { method: 'DELETE', headers });
      } catch {
        // Best-effort WHIP session teardown
      }
    }
  }

  public async stopAll(): Promise<void> {
    const ids = Array.from(this.sessions.keys());
    await Promise.all(ids.map((id) => this.stopSession(id)));
  }

  public async pollStats(destinationId: string): Promise<WhipSessionStats | null> {
    const sess = this.sessions.get(destinationId);
    if (!sess) return null;

    let totalBytes = 0;
    try {
      const report = await sess.pc.getStats();
      report.forEach((stat) => {
        if (stat.type === 'outbound-rtp' && typeof stat.bytesSent === 'number') {
          totalBytes += stat.bytesSent;
        }
      });
    } catch {
      // Ignore transient stats read error
    }

    const now = performance.now();
    const dtSec = Math.max(0.25, (now - sess.lastStatsTime) / 1000);
    const deltaBytes = Math.max(0, totalBytes - sess.lastBytesSent);
    const bitrateKbps = Math.round((deltaBytes * 8) / dtSec / 1000);

    sess.lastBytesSent = totalBytes;
    sess.lastStatsTime = now;

    return {
      destinationId,
      connectionState: sess.pc.connectionState,
      iceState: sess.pc.iceConnectionState,
      bytesSent: totalBytes,
      bitrateKbps,
    };
  }
}

export const whipStreamer = new WhipStreamerEngine();
