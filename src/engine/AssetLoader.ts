// AssetManifest Loader: Allows users to drop custom PNG Sprite Sheets into public/sprites/
// and automatically override procedural sprites without modifying game logic.

export interface SpriteManifest {
  version: number;
  sprites: {
    player_chinese: string | null;
    player_european: string | null;
    monsters: Record<string, string>;
    bosses: Record<string, string>;
    npcs: Record<string, string>;
  };
  frameSize: { width: number; height: number };
}

class AssetLoader {
  private images = new Map<string, HTMLImageElement>();
  public manifest: SpriteManifest | null = null;
  public loadedCount = 0;

  public async init(): Promise<void> {
    try {
      const res = await fetch('/sprites/manifest.json');
      if (!res.ok) return;
      const data = (await res.json()) as SpriteManifest;
      this.manifest = data;

      const entries: [string, string | null | undefined][] = [
        ['player_chinese', data.sprites.player_chinese],
        ['player_european', data.sprites.player_european],
        ...Object.entries(data.sprites.monsters || {}).map(([k, v]) => [`monster_${k}`, v] as [string, string]),
        ...Object.entries(data.sprites.bosses || {}).map(([k, v]) => [`boss_${k}`, v] as [string, string]),
        ...Object.entries(data.sprites.npcs || {}).map(([k, v]) => [`npc_${k}`, v] as [string, string]),
      ];

      await Promise.all(
        entries.map(([key, src]) => {
          if (!src) return Promise.resolve();
          return new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              this.images.set(key, img);
              this.loadedCount += 1;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = src.startsWith('/') ? src : `/sprites/${src}`;
          });
        })
      );
    } catch {
      // Fallback cleanly to procedural renderer
    }
  }

  public getSprite(key: string): HTMLImageElement | undefined {
    return this.images.get(key);
  }
}

export const assetLoader = new AssetLoader();
