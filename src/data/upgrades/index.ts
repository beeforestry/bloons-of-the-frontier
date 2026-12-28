// Every tower's upgrade paths, by faction. Importing this fills PATHS (src/data/paths.ts).
import { PATHS } from '../paths';
import { PRIMATE_PATHS } from './primates';
import { FLORA_PATHS } from './flora';
import { VANGUARD_PATHS } from './vanguard';
import { FRONTIER_PATHS } from './frontier';

Object.assign(PATHS, PRIMATE_PATHS, FLORA_PATHS, VANGUARD_PATHS, FRONTIER_PATHS);
