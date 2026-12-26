/**
 * Técnica en inglés: traducción de `technique.ts`, con las mismas claves y el mismo orden.
 * Se descarga solo con la app en inglés. Si cambiás un texto en español, cambialo acá también.
 */
import type { Technique } from './technique';

const EXHALE_UP = 'Breathe out as you push or pull, and breathe in on the way back.';
const t = (setup: string[], steps: string[], mistakes: [string, string][], tip: string, breath = EXHALE_UP): Technique => ({ setup, steps, mistakes, breath, tip });

export const TECHNIQUE_EN: Record<string, Technique> = {
  'press-pecho-sentado': t(
    ['Adjust the seat so the handles sit level with the middle of your chest.', 'Back and head against the pad, feet flat on the floor.', 'Squeeze your shoulder blades together and keep your shoulders down.'],
    ['Push forward until your elbows are almost straight, without locking them.', 'Pause briefly and squeeze your chest.', 'Return over 2 to 3 seconds until you feel your chest stretch.'],
    [['Elbows flared out at shoulder height', 'lower them a little: about 45–70° from your body'], ['Lifting your back off the pad to push', 'lower the weight and keep your shoulder blades on the pad']],
    'Think about bringing your elbows together, not about pushing with your hands.'),
  'banca-convergente': t(
    ['Seat adjusted so the handles are level with the middle of your chest.', 'Shoulder blades together against the backrest.', 'Firm grip with your wrists straight.'],
    ['Push: the handles move toward each other.', 'Finish with your hands almost together, squeezing your chest.', 'Open slowly until you feel the stretch, without letting the weight drop.'],
    [['Letting your shoulders roll forward at the end', 'keep your chest up and your shoulders back'], ['Bouncing the weight at the bottom', 'stop before the plates touch']],
    'The inward path is what sets it apart: make the most of the last part.'),
  'press-inclinado-mancuernas': t(
    ['Bench at about 30–45°.', 'Bring the dumbbells up with help from your knees.', 'Shoulder blades together and feet flat on the floor.'],
    ['Start with the dumbbells at the sides of your upper chest.', 'Push up, bringing them closer without banging them together.', 'Lower over 2 to 3 seconds until your elbows go just past the line of your body.'],
    [['Bench too upright', 'lower it: otherwise your shoulders work more than your chest'], ['Forearms tilted at the bottom', 'keep them vertical at all times, under the dumbbell'], ['Arching your back a lot', 'your glutes stay on the bench']],
    'At the top, the dumbbells are over your shoulders, not over your face.'),
  'press-inclinado-maquina': t(
    ['Seat adjusted so the handles start level with your upper chest.', 'Load the same plates on each side.', 'Back against the pad and shoulder blades together.'],
    ['Push up and forward, following the path of the machine.', 'Stop just before your elbows lock.', 'Lower slowly until you feel the stretch in your upper chest.'],
    [['Shrugging your shoulders toward your ears', 'keep them down through the whole movement'], ['Cutting the way down in half', 'use less weight and do the full range']],
    'Push evenly with both arms: if one gets there first, lower the weight.'),
  mariposa: t(
    ['Seat adjusted so your hands are at chest height.', 'Back against the pad and chest up.', 'Elbows slightly bent: that angle does not change.'],
    ['Close your arms in an arc, like a hug.', 'Squeeze your chest for 1 second when your hands meet.', 'Open slowly until your arms are in line with your body.'],
    [['Bending your elbows to help', 'fix the elbow and move only the shoulder'], ['Opening too far back', 'stop when your elbows reach the line of your shoulders']],
    'If the front of your shoulder bothers you, open a little less.'),
  'jalon-pecho': t(
    ['Adjust the roller so your thighs are held firmly.', 'Grip a little wider than your shoulders, palms facing forward.', 'Chest up, torso leaning back slightly.'],
    ['Lower your shoulders first, then bend your elbows.', 'Bring the bar to your upper chest, with your elbows toward the floor.', 'Go up over 2 to 3 seconds until your arms are straight.'],
    [['Swinging to bring the weight down', 'keep your torso still and use less weight'], ['Pulling the bar behind your neck', 'always in front, to your chest'], ['Pulling only with your arms', 'think about bringing your elbows to your pockets']],
    'It is the base for pull-ups: the last part, close to your chest, is the hardest and the most useful.'),
  dominadas: t(
    ['Grip a little wider than your shoulders, palms facing forward.', 'Hang with your arms straight.', 'Squeeze your abs and glutes so you do not swing.'],
    ['Lower your shoulders before you bend your elbows.', 'Pull your chest toward the bar until your chin is over it.', 'Lower over 2 to 3 seconds until your arms are straight.'],
    [['Swinging your legs', 'cross your feet and keep your body tight'], ['Stretching your neck to reach', 'pull with your back; if you cannot get there, use assistance'], ['Lowering only halfway', 'a rep counts if it ends with your arms straight']],
    'If you can only do a few, do several sets of 1 or 2 good reps with long rests.'),
  'dominadas-asistidas': t(
    ['Choose the assistance: more weight on the machine = more help.', 'Rest your knees on the pad.', 'Grip a little wider than your shoulders.'],
    ['Lower your shoulders and pull your chest to the bar.', 'Get your chin over it.', 'Lower over 3 to 4 seconds until your arms are straight.'],
    [['Pushing with your legs', 'the pad just follows along, the strength comes from your back'], ['Letting yourself drop', 'the slow way down is what builds the most strength']],
    'Take assistance off little by little: that is your progress toward the unassisted pull-up.'),
  'dominadas-negativas': t(
    ['Put a box or bench under the bar.', 'Jump or step up until your chin is over the bar.', 'Abs and glutes tight.'],
    ['Hold for 1 second at the top.', 'Lower over 3 to 5 seconds, braking the whole way.', 'Finish with your arms straight, step on the box and go up again.'],
    [['Dropping in the second half', 'if you cannot control it, keep one foot on the box'], ['Going up on arm strength alone', 'save your energy for the way down: go up with help']],
    'Few reps, very slow. When you can no longer brake, the set is over.', 'Breathe in at the top and let the air out slowly as you lower.'),
  'remo-maquina': t(
    ['Adjust the chest pad so you reach the handles with your arms straight.', 'Chest on the pad and back straight.', 'Feet flat on the floor.'],
    ['Pull your elbows back, close to your body.', 'Squeeze your shoulder blades together for 1 second.', 'Return slowly until your arms are straight and let your shoulder blades spread apart.'],
    [['Lifting your chest off the pad to pull', 'lower the weight and keep the contact'], ['Shrugging your shoulders', 'think about moving them away from your ears']],
    'Imagine you are squeezing a pen between your shoulder blades.'),
  'remo-mancuerna': t(
    ['Knee and hand of the same side on the bench.', 'The other leg firm on the floor.', 'Back flat, almost parallel to the floor.'],
    ['Let your arm hang straight down.', 'Bring your elbow toward your hip, close to your body.', 'Lower over 2 to 3 seconds until your arm is straight.'],
    [['Twisting your torso to lift', 'your shoulders stay facing the floor'], ['Pulling toward your chest', 'the path goes toward your hip'], ['Rounded back', 'chest out and abs tight']],
    'Pull with your elbow: your hand is just a hook.'),
  'banco-lumbar': t(
    ['Adjust the pad so it sits just below your hips: they have to be able to bend.', 'Heels locked in and legs almost straight.', 'Arms crossed over your chest.'],
    ['Lower by bending at the hips, with a long back.', 'Come up squeezing your glutes until you are in a straight line.', 'Pause for 1 second at the top.'],
    [['Leaning too far back at the top', 'stop when your body is straight'], ['Using momentum to come up', 'do it slowly; if it is too easy, hold a plate on your chest']],
    'It works your glutes and hamstrings as well as your lower back: push your hips into the pad.'),
  'press-militar-maquina': t(
    ['Seat adjusted so the handles start at shoulder or chin height.', 'Back against the pad and abs tight.', 'Wrists straight.'],
    ['Push up until your elbows are almost straight.', 'Do not shrug your shoulders up to your ears.', 'Lower over 2 to 3 seconds to chin height.'],
    [['Arching your lower back', 'lower the weight and tighten your abs'], ['Elbows too far back', 'bring them a little in front of your body']],
    'Elbows slightly forward, not fully out to the sides: it is more comfortable for the shoulder.'),
  'press-militar-mancuernas': t(
    ['Backrest almost vertical, back well supported.', 'Bring the dumbbells to your shoulders with help from your knees.', 'Forearms vertical, elbows slightly forward.'],
    ['Push up, bringing the dumbbells closer without banging them together.', 'Finish with your arms almost straight overhead.', 'Lower slowly to ear height.'],
    [['Lifting your lower back off the pad', 'abs tight and less weight'], ['Lowering too far or not enough', 'the right point is with your elbow just below your shoulder']],
    'The weight you log is that of a single dumbbell.'),
  'vuelos-laterales': t(
    ['Standing, feet hip-width apart.', 'Elbows slightly bent and fixed.', 'Torso leaning slightly forward, shoulders down.'],
    ['Raise your arms out to the sides, leading with your elbows.', 'Stop at shoulder height.', 'Lower over 2 to 3 seconds without resting at the bottom.'],
    [['Swinging your body', 'use less weight: this exercise is done light'], ['Going above your shoulders', 'any higher and the traps take over'], ['Shrugging your shoulders', 'think about moving your hands away, not up']],
    'As if you were pouring water from a jug: your elbow is level with your hand or higher.'),
  'elevacion-lateral-polea': t(
    ['Pulley at the very bottom, side-on to the machine.', 'Take the handle with the hand farther away: the cable crosses in front of you.', 'Other hand on your waist or holding the machine.'],
    ['Raise your arm out to the side with your elbow slightly bent.', 'Stop at shoulder height.', 'Lower slowly, letting the cable take your hand across the front of your body.'],
    [['Leaning your torso to lift', 'stay upright and go down one plate'], ['Lowering fast', 'the cable pulls the whole way: use it by braking']],
    'Do your weaker side first and match the same number of reps with the other.'),
  'vuelos-frontales': t(
    ['Standing, dumbbells in front of your thighs, palms facing you.', 'Abs and glutes tight.', 'Elbows slightly bent.'],
    ['Raise your arms forward to shoulder height.', 'Pause briefly.', 'Lower over 2 to 3 seconds.'],
    [['Leaning back', 'if you need momentum, it is too heavy'], ['Going up to your head', 'shoulder height is enough']],
    'Presses already work this part of the shoulder a lot: a little volume is enough.'),
  'elevacion-frontal-polea': t(
    ['Pulley at the bottom, your back to the machine, with the cable between your legs.', 'Hold the bar with your palms facing down.', 'One step forward so the cable is tight.'],
    ['Raise the bar forward to shoulder height.', 'Pause briefly.', 'Lower slowly without letting the plates rest.'],
    [['Arching your back', 'squeeze your abs and glutes'], ['Bending your elbows as you lift', 'keep the same angle throughout']],
    'Go down one plate and gain control: your shoulder feels it more.'),
  'encogimiento-hombro-barra': t(
    ['Standing, bar in front of your thighs.', 'Shoulder-width grip, arms straight.', 'Chest up and neck long.'],
    ['Raise your shoulders straight up toward your ears.', 'Hold for 1 second at the top.', 'Lower slowly until your traps are well stretched.'],
    [['Rolling your shoulders in circles', 'the path is only up and down'], ['Bending your elbows', 'your arms are ropes: they do not pull'], ['Pushing your head forward', 'look straight ahead, chin neutral']],
    'The pause at the top is worth more than adding plates.'),
  'curl-alternado': t(
    ['Standing, dumbbells at your sides.', 'Elbows close to your body.', 'Shoulders back and abs tight.'],
    ['Raise one dumbbell, turning your palm up.', 'Squeeze your biceps at the top, without moving your elbow forward.', 'Lower over 2 to 3 seconds and switch arms.'],
    [['Swinging your torso', 'lean against a wall to test it: the right weight still goes up'], ['Starting one arm before finishing the other', 'one dumbbell at a time']],
    'One rep on each side counts as one: count both arms the same.'),
  'curl-martillo': t(
    ['Standing, palms facing each other.', 'Elbows close to your body.', 'Wrists straight.'],
    ['Raise the dumbbells without turning your hands.', 'Stop when your forearm almost touches your upper arm.', 'Lower over 2 to 3 seconds until your arms are straight.'],
    [['Moving your elbows forward', 'they stay still at your sides'], ['Bending your wrist', 'keep it in line with your forearm']],
    'It also works your forearm and the side of your arm: you can usually use a little more weight.'),
  'curl-inclinado': t(
    ['Bench at about 45–60°, back and head supported.', 'Arms hanging straight toward the floor.', 'Palms facing forward.'],
    ['Curl up without moving your elbows forward.', 'Squeeze at the top for 1 second.', 'Lower slowly until your arms are fully straight.'],
    [['Moving your elbows forward', 'your upper arm stays vertical'], ['Lifting your shoulders off the pad', 'chest up against the backrest']],
    'Your biceps start stretched: use less weight than in the standing curl.'),
  'curl-21': t(
    ['Standing, light dumbbells, palms facing forward.', 'Elbows close to your body.', 'It is 21 reps in a row, with no rest.'],
    ['7 from the bottom to halfway (90°).', '7 from halfway to the top.', '7 full reps, then hold at 90° for as long as your routine says.'],
    [['Choosing your regular curl weight', 'use about half'], ['Rushing the last 7', 'if you lose control, stop there']],
    'The isometric part means truly still: elbows at 90° and keep breathing.'),
  'banco-scott': t(
    ['Seat adjusted so your armpits rest over the edge of the pad.', 'Upper arms fully supported.', 'Grip with your palms facing up.'],
    ['Curl up until your forearm is almost vertical.', 'Squeeze your biceps for 1 second.', 'Lower over 3 seconds until your elbows are almost straight.'],
    [['Straightening suddenly at the bottom', 'brake on the way down: that is where your elbow is most exposed'], ['Lifting your elbows off the pad', 'if they come off, it is too heavy']],
    'The pad does not let you cheat: you will move less weight, and that is fine.'),
  'curl-invertido': t(
    ['Standing, holding the bar with your palms facing down.', 'Hands shoulder-width apart.', 'Elbows close to your body and wrists straight.'],
    ['Raise the bar without bending your wrists.', 'Stop at chest height.', 'Lower over 2 to 3 seconds.'],
    [['Dropped wrists', 'keep your knuckles in line with your forearm'], ['Elbows out', 'bring them closer to your body']],
    'If your wrist bothers you, try an EZ bar.'),
  'curl-muneca': t(
    ['Seated, forearms resting on your thighs.', 'Palms up, wrists past your knees.', 'Light dumbbells.'],
    ['Let your hand drop to stretch.', 'Raise only your hand, without moving your forearm.', 'Squeeze for 1 second at the top and lower slowly.'],
    [['Lifting your forearms', 'they stay against your thighs'], ['Doing it fast', 'it is short: 1 second at the top, 2 to lower']],
    'Many reps with little weight are better than a few with a lot.'),
  'curl-muneca-invertido': t(
    ['Seated, forearms resting on your thighs.', 'Palms down, wrists past your knees.', 'Less weight than with your palms up.'],
    ['Let your hand drop.', 'Raise your knuckles toward the ceiling.', 'Pause briefly and lower slowly.'],
    [['Using the same weight as in the other curl', 'this muscle is smaller: start with half'], ['Helping with your elbow', 'only your wrist moves']],
    'It balances out all the gripping you do in pulling exercises.'),
  'press-frances': t(
    ['Lying down, feet on the floor.', 'Bar over your shoulders with your arms straight.', 'Narrow grip, elbows pointing at the ceiling.'],
    ['Bend only your elbows and lower the bar toward your forehead or just behind it.', 'Your upper arms stay almost still.', 'Straighten your elbows without snapping them locked.'],
    [['Flaring your elbows', 'keep them shoulder-width apart'], ['Turning it into a press', 'your upper arm does not drop, only your forearm']],
    'If your elbow bothers you, take the bar a little farther behind your head and use less weight.', 'Breathe in as you lower and out as you extend.'),
  fondera: t(
    ['Seated with your back against the pad.', 'Handles at your sides, elbows back.', 'Shoulders down, away from your ears.'],
    ['Push down until your elbows are almost straight.', 'Squeeze your triceps for 1 second.', 'Come up slowly until your elbows are at about 90°.'],
    [['Letting the weight lift your shoulders', 'stop sooner: your elbow does not go above shoulder height'], ['Flaring your elbows', 'keep them pointing back']],
    'Torso upright to work your triceps; leaning forward adds chest.'),
  'triceps-polea-barra': t(
    ['Pulley at the top, one step back from the machine.', 'Elbows close to your body.', 'Torso leaning slightly forward, abs tight.'],
    ['Straighten your elbows until the bar reaches your thighs.', 'Squeeze for 1 second at the bottom.', 'Come up slowly until your forearm goes just past 90°.'],
    [['Moving your elbows', 'only your forearm moves'], ['Pushing with your body weight', 'go down one plate and stay still']],
    'Firm wrists: push with the heel of your hand.'),
  'sentadilla-smith': t(
    ['Bar on your traps, not on your neck.', 'Feet shoulder-width apart and a little in front of the bar.', 'Toes pointing slightly out.'],
    ['Unlock the bar and breathe in.', 'Lower by taking your hips back and your knees toward your toes.', 'Go down until your thighs are parallel to the floor, then come up pushing with your whole foot.'],
    [['Knees caving in', 'push them out the whole way'], ['Heels lifting', 'move your feet a little forward'], ['Rounding your back at the bottom', 'go only as low as you can keep it neutral']],
    'Learn to lock the bar before you add weight, and set the safety stops.', 'Breathe in at the top, hold it on the way down and let it out on the way up.'),
  'sentadilla-isometrica': t(
    ['Back against the wall.', 'Feet hip-width apart, about 45 cm from the wall.', 'Knees at 90°, above your ankles.'],
    ['Slide your back down until your thighs are parallel to the floor.', 'Push into the floor with your whole foot.', 'Hold for the time shown, breathing evenly.'],
    [['Pushing on your thighs with your hands', 'let them hang loose'], ['Knees going past your feet', 'move your feet away from the wall'], ['Holding your breath', 'breathe in and out without stopping']],
    'If it is too much, stay a little higher and add seconds each week.', 'Breathe evenly the whole time, without holding your breath.'),
  'prensa-45': t(
    ['Back and hips well supported.', 'Feet shoulder-width apart, in the center of the platform.', 'Release the safety catches and hold the handles.'],
    ['Lower by bending your knees toward your shoulders.', 'Stop before your glutes lift off the seat.', 'Push with your whole foot, without locking your knees at the top.'],
    [['Your glutes lift at the bottom', 'stop the movement a little sooner'], ['Locking your knees', 'always keep them slightly bent'], ['Knees caving in', 'they follow the line of your feet']],
    'Feet higher: more glutes and hamstrings. Lower: more quads.', 'Breathe in as you lower and out as you push.'),
  'banca-cuadriceps': t(
    ['Backrest adjusted so your knee lines up with the machine’s pivot.', 'Roller resting just above your foot.', 'Hold the handles.'],
    ['Extend your knees until they are almost straight.', 'Squeeze your quads for 1 second.', 'Lower over 2 to 3 seconds.'],
    [['Kicking with momentum', 'lift evenly and pause at the top'], ['Lifting your glutes', 'hold the handles and lower the weight']],
    'If your knee bothers you, use less weight and stop the movement where it does not hurt.'),
  'sillon-isquios': t(
    ['Knee lined up with the machine’s pivot.', 'Top pad firm on your thighs.', 'Roller behind your ankles.'],
    ['Bring your heels down and back.', 'Squeeze for 1 second at the end.', 'Return slowly until your legs are almost straight.'],
    [['Lifting your back off the pad', 'stay against the backrest'], ['Letting go on the way back', 'braking it over 2 to 3 seconds is half of the exercise']],
    'It is a different machine from the lying one: do not compare the weights.'),
  'banca-isquios': t(
    ['Face down, with your knees just off the edge.', 'Roller just above your heels.', 'Hips against the bench and hands on the handles.'],
    ['Bring your heels toward your glutes.', 'Squeeze for 1 second.', 'Lower over 3 seconds without letting the weight rest.'],
    [['Lifting your hips', 'press them into the bench or lower the weight'], ['Cutting the range short', 'go up until you pass 90°']],
    'Toes toward your shins: you feel your hamstrings more.'),
  'peso-muerto-rumano': t(
    ['Standing, feet hip-width apart.', 'Dumbbells in front of your thighs.', 'Shoulders back, knees slightly bent.'],
    ['Push your hips back, as if closing a door with your glutes.', 'Lower the dumbbells close to your legs, with your back flat.', 'When you feel your hamstrings pull, come back by pushing your hips forward.'],
    [['Rounding your back', 'chest out; lower only as far as you can keep it flat'], ['Turning it into a squat', 'your knees barely move, your hips do'], ['Dumbbells far from your body', 'they should brush your legs']],
    'The movement ends where your flexibility ends, not at the floor.', 'Breathe in at the top, hold it on the way down and let it out on the way up.'),
  'hip-thrust': t(
    ['Shoulder blades resting on the edge of the bench.', 'Bar over your hips, with a pad.', 'Feet hip-width apart; at the top, your shins are vertical.'],
    ['Push through your heels and raise your hips.', 'Finish with your torso parallel to the floor, squeezing your glutes for 1 second.', 'Lower slowly without resting completely.'],
    [['Arching your lower back at the top', 'chin to your chest and ribs down'], ['Pushing with your toes', 'the weight goes through your heels'], ['Feet too far away', 'your hamstrings work more than your glutes']],
    'The pause at the top is the key. Log the weight per side of the bar.'),
  'patada-gluteos-polea': t(
    ['Ankle strap on the low pulley, facing the machine.', 'Hands on the machine, torso leaning slightly.', 'Supporting leg with a soft knee.'],
    ['Take your leg back, pushing with your heel.', 'Stop when your glute squeezes, without moving your back.', 'Return forward slowly.'],
    [['Arching your back to go higher', 'the movement is short: your hip does it'], ['Swinging your leg', '1 second up, 2 seconds down']],
    'If you feel it in your lower back and not in your glute, raise your leg less.'),
  'pantorrilla-sentado': t(
    ['Balls of your feet on the support, heels in the air.', 'Pad over your thighs, close to your knees.', 'Back straight.'],
    ['Lower your heels until you feel the stretch.', 'Go up as high as you can.', 'Hold for 1 second at the top and lower slowly.'],
    [['Bouncing at the bottom', 'pause in the stretch'], ['Short range', 'use less weight and reach both ends']],
    'With your knee bent, the soleus works more: the deep part of the calf.'),
  'banca-pantorrillas': t(
    ['Shoulders under the pads.', 'Balls of your feet on the step, heels in the air.', 'Legs straight without locking your knees.'],
    ['Lower your heels below the step.', 'Rise onto your toes as high as possible.', 'Hold for 1 second and lower over 2.'],
    [['Bending your knees to help', 'only your ankle moves'], ['Bouncing', 'pause at the bottom and pause at the top']],
    'Push with your big toe: it keeps your foot from rolling outward.'),
  'aductor-maquina': t(
    ['Seated with your back against the pad.', 'Pads on the inside of your knees.', 'Open to a comfortable point.'],
    ['Close your legs, squeezing the pads.', 'Hold for 1 second.', 'Open over 2 to 3 seconds without letting the weight win.'],
    [['Opening too far from the start', 'begin with a comfortable range and add to it little by little'], ['Slamming it closed', 'do it evenly, without banging']],
    'Adductors get overloaded easily: add weight little by little.'),
  'sillon-abductor': t(
    ['Seated with your back against the pad.', 'Pads on the outside of your knees.', 'Feet on the supports.'],
    ['Open your legs, pushing with your knees.', 'Hold for 1 second open.', 'Close over 2 to 3 seconds without letting the plates rest.'],
    [['Rocking your torso', 'stay against the pad and lower the weight'], ['Pushing with your feet', 'the strength comes from the side of your hips']],
    'It works the side of your glutes, which steadies your knee when you walk and squat.'),
  'subir-bajar-step': t(
    ['A step at a height where your knee does not go past 90°.', 'Whole foot on top of the step.', 'Torso upright, looking ahead.'],
    ['Push through the heel of your top foot.', 'Go up until your hip is straight, without pushing off with your bottom foot.', 'Lower slowly with the same leg and switch sides.'],
    [['Pushing off with your back leg', 'it should barely push: it just follows along'], ['Knee caving in', 'keep it in line with your foot'], ['Only your toes on the step', 'your heel goes on the step']],
    'The slow way down does the most work: count 2 seconds.'),
  'abdominales-cortos': t(
    ['On your back, knees bent and feet on the floor.', 'Hands behind your head, without pulling.', 'Lower back against the floor.'],
    ['Bring your ribs toward your hips.', 'Lift only your shoulder blades.', 'Hold for 1 second and lower slowly.'],
    [['Pulling on your neck', 'leave room for a fist between your chin and your chest'], ['Coming all the way up to sitting', 'it is a short movement']],
    'Let all your air out at the top: your abs squeeze twice as hard.'),
  'abdominales-oblicuos': t(
    ['On your back, knees bent.', 'Hands behind your head, elbows open.', 'Lower back against the floor.'],
    ['Come up while turning your torso.', 'Bring one elbow toward the opposite knee.', 'Lower slowly and switch sides.'],
    [['Moving only your elbow', 'your whole shoulder turns, not your arm'], ['Pulling on your head', 'your hands barely hold it']],
    'Think about bringing your armpit to your knee: the turn comes from your torso.'),
  'abdominales-bisagra': t(
    ['On your back, one leg straight and the other bent with the foot on the floor.', 'Arms straight behind your head.', 'Lower back against the floor.'],
    ['Raise your torso and your straight leg at the same time.', 'Bring your hands toward your foot.', 'Lower slowly without fully resting your leg.'],
    [['Swinging your arms for momentum', 'come up with your abs, your arms just follow'], ['Arching your back on the way down', 'stop before your lower back lifts off']],
    'If it is hard, bend the leg you raise a little.'),
  'plancha-baja': t(
    ['Forearms on the floor, elbows under your shoulders.', 'Feet hip-width apart, on your toes.', 'Eyes on the floor, neck long.'],
    ['Raise your hips until you form a line from your head to your heels.', 'Squeeze your glutes and abs.', 'Hold, pushing into the floor with your forearms.'],
    [['Hips sagging', 'squeeze your glutes; if you cannot, end the set'], ['Glutes too high', 'lower them to the line of your shoulders'], ['Holding your breath', 'take short, even breaths']],
    'Better 20 perfect seconds than a minute with your hips sagging.', 'Breathe evenly the whole time, without holding your breath.'),
  'plancha-alta': t(
    ['Hands under your shoulders, fingers spread.', 'Arms straight without locking.', 'On your toes, legs firm.'],
    ['Form a straight line from your head to your heels.', 'Push into the floor and spread your shoulder blades.', 'Hold, squeezing your abs and glutes.'],
    [['Letting your chest sink between your shoulders', 'push into the floor with your hands'], ['Hips sagging', 'pull your belly button in and squeeze your glutes']],
    'If your wrists bother you, do it on your fists or forearms.', 'Breathe evenly the whole time, without holding your breath.'),
  'plancha-subo-bajo': t(
    ['Start in a low plank, with your forearms on the floor.', 'Feet a little wider apart than in the regular plank.', 'Abs and glutes tight.'],
    ['Place one hand and then the other until your arms are straight.', 'Lower one elbow and then the other.', 'On the next one, start with the opposite hand.'],
    [['Rocking your hips', 'spread your feet wider and go slower'], ['Placing your hand too far away', 'it goes where your elbow was, under your shoulder']],
    'Imagine a glass of water on your back: it must not spill.', 'Breathe out as you go up and do not hold your breath between changes.'),
  escaladores: t(
    ['High plank: hands under your shoulders.', 'Body in a straight line.', 'Abs tight before you start.'],
    ['Bring one knee toward your chest.', 'Take your foot back and switch legs.', 'Keep your hips at the same height the whole time.'],
    [['Glutes going up', 'slow down and return to the straight line'], ['Shoulders behind your hands', 'keep them right above']],
    'Form first, speed second.', 'Breathe in rhythm, without holding your breath.'),
};
