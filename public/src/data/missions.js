// Mission trees: exactly the trees in reference/eu4_missions_expanded.Rmd (missions_rmd.js) and
// reference/eu4_missions_part2.Rmd (missions_part2.js). Nations without a tree in those files have no missions.
// Row format: [id, column 0-4, title, description, goal, reward, requires[], earliest year, AI weight]
// goal:   own:[areas] pct | dev | army | artillery | tech:{adm|dip|mil} | allied:[tags] | stab | gone:[tags]
//         independent | colonies:{area,n} | gp | rank | buildings | income | prestige | provinces | subjects
//         inst | noLoans | treasury | capitalDev | armyTradition | religion | anyOf | unionOver | formed | emperor ...
// reward: claims:[areas] cores:[areas] prestige gold(months of income) stab manpower(share) adm dip mil
//         devArea:{area,n} mod:{name,years,fx} unionCB ia mandate
import { RMD_MISSIONS } from './missions_rmd.js';
import { PART2_MISSIONS } from './missions_part2.js';

export const MISSIONS = {};
for (const src of [RMD_MISSIONS, PART2_MISSIONS]) for (const [tag, rows] of Object.entries(src)) MISSIONS[tag] = (MISSIONS[tag] || []).concat(rows);

// no generic tree: the reference lists none
export const GENERIC = [];
