// Every tower's upgrade paths, by faction. Importing this fills PATHS (src/data/paths.ts).
import { LINES, PATHS, linePaths } from '../paths';
import { TANK_LINE } from './tankLine';
import { PRIMATE_PATHS } from './primates';
import { FLORA_PATHS } from './flora';
import { VANGUARD_PATHS } from './vanguard';
import { FRONTIER_PATHS } from './frontier';

Object.assign(PATHS, PRIMATE_PATHS, FLORA_PATHS, VANGUARD_PATHS, FRONTIER_PATHS);
LINES.unsc_tank = TANK_LINE; PATHS.unsc_tank = linePaths(TANK_LINE);
