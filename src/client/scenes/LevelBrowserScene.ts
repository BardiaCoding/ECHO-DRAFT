// src/client/scenes/LevelBrowserScene.ts
import Phaser from 'phaser';
import type { CustomLevel, CustomLevelSummary, LevelListResponse } from '../../shared/levelTypes';
import { sfx } from '../audio/synthSfx';
import { fitCamera } from './scaleHelper';

const COLOR = {
  paper: '#f4efe6',
  card: 0xfbf8f2,
  cardHover: 0xf0c987,
  ink: '#1e242b',
  inkNum: 0x1e242b,
  brass: '#c87d20',
  muted: '#4a5568',
  echo: '#2b6cb0',
  active: 0x2f855a,
};

const PAGE_SIZE = 8;

export class LevelBrowserScene extends Phaser.Scene {
  private levels: CustomLevelSummary[] = [];
  private page = 0;
  private sortMode: 'newest' | 'plays' = 'newest';
  private statusText!: Phaser.GameObjects.Text;
  private listContainer!: Phaser.GameObjects.Container;
  private pageText!: Phaser.GameObjects.Text;

  constructor() {
    super('LevelBrowserScene');
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(COLOR.paper);
    this.page = 0;
    this.listContainer = this.add.container(0, 0);

    this.add
      .text(400, 40, 'COMMUNITY VAULT', {
        fontFamily: 'monospace',
        fontSize: '26px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    this.add
      .text(400, 68, 'Play chambers built by the community', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLOR.muted,
      })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(400, 250, 'LOADING...', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: COLOR.muted,
      })
      .setOrigin(0.5);

    this.pageText = this.add
      .text(400, 470, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLOR.muted,
      })
      .setOrigin(0.5);

    this.buildButtons();
    void this.loadLevels();
  }

  private buildButtons(): void {
    const defs: { id: string; label: string; x: number; y: number; w: number; bg: number; fg: string }[] = [
      { id: 'back', label: '[ BACK ]', x: 60, y: 40, w: 90, bg: COLOR.inkNum, fg: '#fbf8f2' },
      { id: 'new', label: '[ BUILD ]', x: 170, y: 40, w: 110, bg: 0x2b6cb0, fg: '#fbf8f2' },
      { id: 'sort-new', label: 'NEWEST', x: 620, y: 100, w: 110, bg: COLOR.card, fg: COLOR.ink },
      { id: 'sort-plays', label: 'MOST PLAYED', x: 740, y: 100, w: 130, bg: COLOR.card, fg: COLOR.ink },
      { id: 'prev', label: '◀ PREV', x: 300, y: 470, w: 110, bg: COLOR.card, fg: COLOR.ink },
      { id: 'next', label: 'NEXT ▶', x: 500, y: 470, w: 110, bg: COLOR.card, fg: COLOR.ink },
      { id: 'refresh', label: '[ REFRESH ]', x: 700, y: 470, w: 110, bg: COLOR.card, fg: COLOR.ink },
    ];

    for (const d of defs) {
      const rect = this.add
        .rectangle(d.x, d.y, d.w, 30, d.bg)
        .setStrokeStyle(1.5, COLOR.inkNum)
        .setInteractive({ useHandCursor: true });
      this.add
        .text(d.x, d.y, d.label, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: d.fg,
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      rect.on('pointerdown', () => this.onButton(d.id));
      rect.on('pointerover', () => rect.setFillStyle(COLOR.cardHover));
      rect.on('pointerout', () => rect.setFillStyle(d.bg));
    }
  }

  private onButton(id: string): void {
    sfx.switchOn();
    switch (id) {
      case 'back':
        this.scene.start('MainMenu');
        break;
      case 'new':
        this.scene.start('LevelEditorScene');
        break;
      case 'sort-new':
        this.sortMode = 'newest';
        this.page = 0;
        break;
      case 'sort-plays':
        this.sortMode = 'plays';
        this.page = 0;
        break;
      case 'prev':
        this.page = Math.max(0, this.page - 1);
        break;
      case 'next':
        this.page += 1;
        break;
      case 'refresh':
        void this.loadLevels();
        return;
    }
    this.renderList();
  }

  private async loadLevels(): Promise<void> {
    this.statusText.setText('LOADING...');
    this.levels = [];
    try {
      const res = await fetch('/api/levels');
      if (res.ok) {
        const data: LevelListResponse = await res.json();
        this.levels = data.levels ?? [];
      }
    } catch {
      // offline
    }
    this.renderList();
  }

  private sortedLevels(): CustomLevelSummary[] {
    const list = [...this.levels];
    if (this.sortMode === 'plays') {
      list.sort((a, b) => b.plays - a.plays || b.createdAt - a.createdAt);
    } else {
      list.sort((a, b) => b.createdAt - a.createdAt);
    }
    return list;
  }

  private renderList(): void {
    this.listContainer.removeAll(true);
    const sorted = this.sortedLevels();
    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    this.page = Phaser.Math.Clamp(this.page, 0, totalPages - 1);

    if (sorted.length === 0) {
      this.statusText.setText('NO LEVELS YET — BE THE FIRST TO BUILD ONE!');
      this.pageText.setText('');
      return;
    }
    this.statusText.setText('');

    const start = this.page * PAGE_SIZE;
    const slice = sorted.slice(start, start + PAGE_SIZE);

    slice.forEach((lvl, i) => {
      const y = 130 + i * 42;
      const row = this.add.container(0, 0);

      const bg = this.add
        .rectangle(400, y, 720, 36, COLOR.card)
        .setStrokeStyle(1.5, COLOR.inkNum)
        .setInteractive({ useHandCursor: true });

      const date = new Date(lvl.createdAt).toLocaleDateString();
      const text = this.add
        .text(60, y, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: COLOR.ink,
        })
        .setOrigin(0, 0.5);
      text.setText(
        `${lvl.name}\n${lvl.author}  •  ${lvl.plays} plays  •  ${date}`
      );

      const playX = lvl.mine ? 724 : 700;
      const playBtn = this.add
        .text(playX, y, '[ PLAY ]', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#fbf8f2',
          backgroundColor: '#2f855a',
          padding: { x: 12, y: 6 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      const rowButtons: Phaser.GameObjects.Text[] = [playBtn];
      if (lvl.mine) {
        const delBtn = this.add
          .text(640, y, '[ DEL ]', {
            fontFamily: 'monospace',
            fontSize: '12px',
            color: '#fbf8f2',
            backgroundColor: '#b83227',
            padding: { x: 12, y: 6 },
          })
          .setOrigin(0.5)
          .setInteractive({ useHandCursor: true });
        delBtn.on('pointerdown', (_pointer: Phaser.Input.Pointer, _x: number, _y: number, domEvent: PointerEvent) => {
          domEvent.stopPropagation();
          void this.deleteLevel(lvl.id);
        });
        rowButtons.push(delBtn);
      }

      bg.on('pointerover', () => bg.setFillStyle(COLOR.cardHover));
      bg.on('pointerout', () => bg.setFillStyle(COLOR.card));
      bg.on('pointerdown', () => void this.playLevel(lvl.id));
      playBtn.on('pointerdown', () => void this.playLevel(lvl.id));

      row.add([bg, text, ...rowButtons]);
      this.listContainer.add(row);
    });

    this.pageText.setText(`Page ${this.page + 1} / ${totalPages}  •  ${sorted.length} levels`);
  }

  private async deleteLevel(id: string): Promise<void> {
    sfx.laserZap();
    this.statusText.setText('DELETING...');
    try {
      const res = await fetch(`/api/levels/${id}`, { method: 'DELETE' });
      if (res.ok) {
        this.levels = this.levels.filter((l) => l.id !== id);
        this.renderList();
      } else {
        this.statusText.setText('DELETE FAILED');
        this.renderList();
      }
    } catch {
      this.statusText.setText('DELETE FAILED');
      this.renderList();
    }
  }

  private async playLevel(id: string): Promise<void> {
    sfx.switchOn();
    this.statusText.setText('LOADING LEVEL...');
    try {
      const [res, playRes] = await Promise.all([
        fetch(`/api/levels/${id}`),
        fetch(`/api/levels/${id}/play`, { method: 'POST' }),
      ]);
      if (!res.ok) throw new Error('not found');
      const level: CustomLevel = await res.json();
      void playRes;
      this.scene.start('EchoSliceScene', { mode: 'custom', customRoom: level.room });
    } catch {
      this.statusText.setText('FAILED TO LOAD LEVEL');
      this.renderList();
    }
  }
}
