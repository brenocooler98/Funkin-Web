import { LimoRide, LimoRideErect } from './LimoRide.js';
import { MainStageErect } from './MainStageErect.js';
import { MallXmasErect } from './MallXmasErect.js';
import { PhillyBlazin } from './PhillyBlazin.js';
import { PhillyStreets, PhillyStreetsErect } from './PhillyStreets.js';
import { PhillyTrain, PhillyTrainErect } from './PhillyTrain.js';
import { School, SchoolErect, SchoolEvil } from './School.js';
import { SpookyMansion, SpookyMansionErect } from './SpookyMansion.js';
import { Sserafim } from './Sserafim.js';
import { StageScript } from './StageScript.js';
import { TankmanBattlefield, TankmanBattlefieldErect } from './TankmanBattlefield.js';

const SCRIPTS = {
  mainStageErect: MainStageErect,
  spookyMansion: SpookyMansion,
  spookyMansionErect: SpookyMansionErect,
  phillyTrain: PhillyTrain,
  phillyTrainErect: PhillyTrainErect,
  limoRide: LimoRide,
  limoRideErect: LimoRideErect,
  mallXmasErect: MallXmasErect,
  school: School,
  schoolErect: SchoolErect,
  schoolEvil: SchoolEvil,
  schoolEvilErect: SchoolEvil,
  tankmanBattlefield: TankmanBattlefield,
  tankmanBattlefieldErect: TankmanBattlefieldErect,
  phillyStreets: PhillyStreets,
  phillyStreetsErect: PhillyStreetsErect,
  phillyBlazin: PhillyBlazin,
  sserafim: Sserafim
};

export function createStageScript(id, stage, play) {
  return new (SCRIPTS[id] ?? StageScript)(stage, play);
}
