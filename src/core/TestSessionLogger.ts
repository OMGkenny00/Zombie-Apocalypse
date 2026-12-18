import { EventBus } from './EventBus';

export interface TestSessionSummary {
  reason: string;
  activeRoomId: string;
  activeRoomLabel: string;
  spawnedByRoom: Record<string, number>;
  kills: number;
  elapsedSeconds: number;
  playerPosition: { x: number; z: number };
}

interface TestSessionEvent {
  index: number;
  elapsedMs: number;
  timestamp: string;
  type: string;
  data: unknown;
}

export class TestSessionLogger {
  private active = false;
  private startedAt = 0;
  private startedIso = '';
  private sessionId = '';
  private events: TestSessionEvent[] = [];
  private unsubscribers: Array<() => void> = [];

  get isActive(): boolean { return this.active; }
  get eventCount(): number { return this.events.length; }
  get elapsedSeconds(): number {
    return this.active ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  start(bus: EventBus, context: Record<string, unknown>): void {
    this.stopListening();
    this.events = [];
    this.active = true;
    this.startedAt = performance.now();
    this.startedIso = new Date().toISOString();
    this.sessionId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    this.record('session_started', context);
    this.unsubscribers.push(
      bus.on('enemy:spawned', (payload) => this.record('enemy:spawned', payload)),
      bus.on('enemy:damaged', (payload) => this.record('enemy:damaged', payload)),
      bus.on('enemy:dismembered', (payload) => this.record('enemy:dismembered', payload)),
      bus.on('enemy:crawling', (payload) => this.record('enemy:crawling', payload)),
      bus.on('enemy:ragdoll_started', (payload) => this.record('enemy:ragdoll_started', payload)),
      bus.on('enemy:ragdoll_sample', (payload) => this.record('enemy:ragdoll_sample', payload)),
      bus.on('enemy:ragdoll_settled', (payload) => this.record('enemy:ragdoll_settled', payload)),
      bus.on('enemy:killed', (payload) => this.record('enemy:killed', payload)),
      bus.on('player:damaged', (payload) => this.record('player:damaged', payload)),
      bus.on('player:died', (payload) => this.record('player:died', payload)),
      bus.on('test:room_changed', (payload) => this.record('test:room_changed', payload)),
      bus.on('test:specimen_spawned', (payload) => this.record('test:specimen_spawned', payload)),
      bus.on('test:weapon_fired', (payload) => this.record('test:weapon_fired', payload)),
    );
  }

  record(type: string, data: unknown): void {
    if (!this.active) return;
    if (this.events.length >= 12000) this.events.shift();
    this.events.push({
      index: this.events.length + 1,
      elapsedMs: Math.round((performance.now() - this.startedAt) * 10) / 10,
      timestamp: new Date().toISOString(),
      type,
      data,
    });
  }

  downloadSnapshot(summary: TestSessionSummary): void {
    if (this.active) this.download(summary, false);
  }

  finishAndDownload(summary: TestSessionSummary): void {
    if (!this.active) return;
    this.active = false;
    this.stopListening();
    this.download(summary, true);
  }

  private download(summary: TestSessionSummary, finished: boolean): void {
    const payload = {
      format: 'boxhead-zombie-test-log',
      schemaVersion: 1,
      sessionId: this.sessionId,
      startedAt: this.startedIso,
      endedAt: finished ? new Date().toISOString() : null,
      summary,
      eventCount: this.events.length,
      events: this.events,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    anchor.href = url;
    anchor.download = `boxhead-zombie-test-${stamp}.json`;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  private stopListening(): void {
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    this.unsubscribers = [];
  }
}
