import type { SystemContext } from '@ecs/types';
import { Tokens } from '@core/tokens';

export type CaveWeatherState = 'calm' | 'dripping' | 'dust_storm' | 'tremor';

export class WeatherSystem {
  private currentWeather: CaveWeatherState = 'calm';
  private timer = 18;

  getCurrentWeather(): CaveWeatherState {
    return this.currentWeather;
  }

  readonly execute = (ctx: SystemContext): void => {
    this.timer -= ctx.dt;
    if (this.timer > 0) return;

    const store = ctx.container.resolve(Tokens.GameState);
    const data = ctx.container.resolve(Tokens.DataRegistry);
    const layer = data.getLayer(store.getState().currentLayerId);

    const roll = Math.random();
    if (roll < 0.45) {
      this.currentWeather = 'calm';
      this.timer = 16 + Math.random() * 14;
    } else if (roll < 0.72) {
      this.currentWeather = layer.hazardType === 'drips' ? 'dripping' : 'dust_storm';
      this.timer = 12 + Math.random() * 10;
    } else {
      this.currentWeather = 'tremor';
      this.timer = 4.5;
      if (ctx.container.has(Tokens.Renderer)) {
        ctx.container.resolve(Tokens.Renderer).cameraController.addShake(0.16);
      }
    }
  };
}
