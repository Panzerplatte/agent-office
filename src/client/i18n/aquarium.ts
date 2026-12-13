import { strings } from './table';

/** The aquarium on every office floor (world/aquarium.ts, client/aquarium.ts, shared/aquarium.ts), as `t('aquarium.<what>')`. */
export default strings(
  {
    title: '🐠 Aquarium',
    feed: 'Feed the fish',
    neverFed: 'Hungry: nobody has fed them yet',
    fedBy: (v) => `Fed by ${v.name}, ${v.ago}`,
    hungry: 'hungry!',
    justNow: 'just now',
    minAgo: (v) => (v.n === 1 ? '1 min ago' : `${v.n} min ago`),
    hoursAgo: (v) => (v.n === 1 ? '1 hour ago' : `${v.n} hours ago`),
    tinEmpty: (v) => `flakes in ${v.s} s`,
    waitFloor: (v) => `🐠 The fish are still eating: more flakes in ${v.s} s`,
    waitYou: (v) => `🐠 You just fed them: again in ${v.m} min`,
    far: '🐠 Step up to the aquarium to feed the fish',
    help: 'The aquarium against the meeting room’s glass: E sprinkles fish food on the water, and everyone on the floor sees the fish rush up for it. Hungry fish swim slowly near the top. The tin is empty for a little while after each feeding, and you can feed them again yourself every few minutes',
  },
  {
    title: '🐠 Aquarium',
    feed: 'Fische füttern',
    neverFed: 'Hungrig: noch keiner hat sie gefüttert',
    fedBy: (v) => `Gefüttert von ${v.name}, ${v.ago}`,
    hungry: 'hungrig!',
    justNow: 'gerade eben',
    minAgo: (v) => (v.n === 1 ? 'vor 1 Min.' : `vor ${v.n} Min.`),
    hoursAgo: (v) => (v.n === 1 ? 'vor 1 Stunde' : `vor ${v.n} Stunden`),
    tinEmpty: (v) => `Futter in ${v.s} s`,
    waitFloor: (v) => `🐠 Die Fische fressen noch: wieder Futter in ${v.s} s`,
    waitYou: (v) => `🐠 Du hast sie gerade gefüttert: wieder in ${v.m} Min.`,
    far: '🐠 Geh näher ans Aquarium, um die Fische zu füttern',
    help: 'Das Aquarium an der Glaswand des Besprechungsraums: E streut Fischfutter aufs Wasser, und alle auf der Etage sehen, wie die Fische hochschießen und fressen. Hungrige Fische schwimmen langsam oben herum. Nach jeder Fütterung ist die Dose kurz leer, und selbst kannst du sie alle paar Minuten wieder füttern',
  },
);
