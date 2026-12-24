/**
 * Técnica de cada ejercicio (misma clave que exercises.json).
 * `setup`: cómo acomodarse. `steps`: el movimiento. `mistakes`: error → corrección.
 */
export interface Technique {
  setup: string[];
  steps: string[];
  mistakes: [string, string][];
  breath: string;
  tip: string;
}
const EXHALE_UP = 'Soltá el aire al hacer fuerza y tomalo al volver.';
const t = (setup: string[], steps: string[], mistakes: [string, string][], tip: string, breath = EXHALE_UP): Technique => ({ setup, steps, mistakes, breath, tip });

export const TECHNIQUE: Record<string, Technique> = {
  'press-pecho-sentado': t(
    ['Regulá el asiento para que las manijas queden a la altura de la mitad del pecho.', 'Espalda y cabeza apoyadas, pies firmes en el piso.', 'Juntá los omóplatos y llevá los hombros abajo.'],
    ['Empujá hacia adelante hasta casi estirar los codos, sin trabarlos.', 'Pausa corta apretando el pecho.', 'Volvé en 2 a 3 segundos hasta sentir que el pecho se estira.'],
    [['Codos abiertos a la altura de los hombros', 'bajalos un poco: a unos 45–70° del cuerpo'], ['Despegar la espalda para empujar', 'bajá el peso y dejá los omóplatos apoyados']],
    'Pensá en juntar los codos, no en empujar con las manos.'),
  'banca-convergente': t(
    ['Asiento regulado para que las manijas queden a la mitad del pecho.', 'Omóplatos juntos contra el respaldo.', 'Agarre firme con la muñeca derecha.'],
    ['Empujá: las manijas se van acercando entre sí.', 'Terminá con las manos casi juntas, apretando el pecho.', 'Abrí lento hasta sentir el estiramiento, sin dejar caer el peso.'],
    [['Adelantar los hombros al final', 'mantené el pecho alto y los hombros atrás'], ['Rebotar el peso abajo', 'frená antes de que las placas se toquen']],
    'El recorrido hacia adentro es lo que la diferencia: aprovechá el último tramo.'),
  'press-inclinado-mancuernas': t(
    ['Banco a unos 30–45°.', 'Subí las mancuernas con ayuda de las rodillas.', 'Omóplatos juntos y pies firmes en el piso.'],
    ['Empezá con las mancuernas a los costados de la parte alta del pecho.', 'Empujá hacia arriba acercándolas, sin chocarlas.', 'Bajá en 2 a 3 segundos hasta que los codos pasen apenas la línea del cuerpo.'],
    [['Banco demasiado vertical', 'bajalo: si no, trabaja más el hombro que el pecho'], ['Antebrazos inclinados abajo', 'que queden siempre verticales, debajo de la mancuerna'], ['Arquear mucho la espalda', 'la cola no se despega del banco']],
    'Desde arriba, las mancuernas quedan sobre los hombros, no sobre la cara.'),
  'press-inclinado-maquina': t(
    ['Asiento regulado para que las manijas arranquen a la altura de la parte alta del pecho.', 'Cargá los mismos discos de cada lado.', 'Espalda apoyada y omóplatos juntos.'],
    ['Empujá hacia arriba y adelante siguiendo el recorrido de la máquina.', 'Frená justo antes de trabar los codos.', 'Bajá lento hasta sentir el estiramiento en la parte alta del pecho.'],
    [['Subir los hombros hacia las orejas', 'mantenelos abajo durante todo el recorrido'], ['Cortar la bajada a la mitad', 'usá menos peso y hacé el recorrido completo']],
    'Empujá parejo con los dos brazos: si uno llega antes, bajá el peso.'),
  mariposa: t(
    ['Asiento regulado para que las manos queden a la altura del pecho.', 'Espalda apoyada y pecho alto.', 'Codos apenas doblados: ese ángulo no cambia.'],
    ['Cerrá los brazos en arco, como un abrazo.', 'Apretá el pecho 1 segundo cuando las manos se juntan.', 'Abrí lento hasta que los brazos queden en línea con el cuerpo.'],
    [['Doblar los codos para ayudarse', 'fijá el codo y mové solo el hombro'], ['Abrir de más atrás', 'frená cuando los codos llegan a la línea de los hombros']],
    'Si te molesta el hombro adelante, abrí un poco menos.'),
  'jalon-pecho': t(
    ['Ajustá el rodillo para que los muslos queden firmes.', 'Agarre un poco más ancho que los hombros, palmas hacia adelante.', 'Pecho alto, torso apenas hacia atrás.'],
    ['Primero bajá los hombros, después doblá los codos.', 'Llevá la barra a la parte alta del pecho, con los codos hacia el piso.', 'Subí en 2 a 3 segundos hasta estirar los brazos.'],
    [['Hamacarse para bajar el peso', 'dejá el torso quieto y usá menos peso'], ['Llevar la barra detrás de la nuca', 'siempre por delante, al pecho'], ['Tirar solo con los brazos', 'pensá en llevar los codos a los bolsillos']],
    'Es la base para las dominadas: la última parte, cerca del pecho, es la que más cuesta y más sirve.'),
  dominadas: t(
    ['Agarre un poco más ancho que los hombros, palmas hacia adelante.', 'Colgate con los brazos estirados.', 'Apretá abdomen y glúteos para no balancearte.'],
    ['Bajá los hombros antes de doblar los codos.', 'Subí llevando el pecho hacia la barra hasta pasar el mentón.', 'Bajá en 2 a 3 segundos hasta estirar los brazos.'],
    [['Balancear las piernas', 'cruzá los pies y mantené el cuerpo firme'], ['Estirar el cuello para llegar', 'subí con la espalda; si no llegás, usá asistencia'], ['Media bajada', 'una repetición cuenta si termina con los brazos estirados']],
    'Si te salen pocas, hacé varias series de 1 o 2 bien hechas con descanso largo.'),
  'dominadas-asistidas': t(
    ['Elegí la asistencia: más peso en la máquina = más ayuda.', 'Apoyá las rodillas en la almohadilla.', 'Agarre un poco más ancho que los hombros.'],
    ['Bajá los hombros y subí llevando el pecho a la barra.', 'Pasá el mentón por encima.', 'Bajá en 3 a 4 segundos hasta estirar los brazos.'],
    [['Empujar con las piernas', 'la almohadilla acompaña, la fuerza sale de la espalda'], ['Dejarse caer', 'la bajada lenta es lo que más fuerza te da']],
    'Sacá asistencia de a poco: ese es tu progreso hacia la dominada libre.'),
  'dominadas-negativas': t(
    ['Poné un cajón o banco debajo de la barra.', 'Subí con un salto o pisando hasta tener el mentón sobre la barra.', 'Abdomen y glúteos firmes.'],
    ['Sostené 1 segundo arriba.', 'Bajá en 3 a 5 segundos, frenando todo el recorrido.', 'Terminá con los brazos estirados, pisá el cajón y volvé a subir.'],
    [['Caer en la segunda mitad', 'si no la controlás, dejá un pie apoyado'], ['Subir a pura fuerza de brazos', 'guardá la energía para la bajada: subí con ayuda']],
    'Pocas repeticiones, bien lentas. Cuando ya no podés frenar, terminó la serie.', 'Tomá aire arriba y soltalo despacio mientras bajás.'),
  'remo-maquina': t(
    ['Regulá el apoyo del pecho para que llegues a las manijas con los brazos estirados.', 'Pecho apoyado y espalda derecha.', 'Pies firmes en el piso.'],
    ['Tirá llevando los codos hacia atrás, cerca del cuerpo.', 'Juntá los omóplatos 1 segundo.', 'Volvé lento hasta estirar los brazos y dejar que los omóplatos se separen.'],
    [['Despegar el pecho para tirar', 'bajá el peso y mantené el apoyo'], ['Subir los hombros', 'pensá en alejarlos de las orejas']],
    'Imaginá que apretás una lapicera entre los omóplatos.'),
  'remo-mancuerna': t(
    ['Rodilla y mano del mismo lado apoyadas en el banco.', 'La otra pierna firme en el piso.', 'Espalda recta, casi paralela al piso.'],
    ['Dejá el brazo estirado hacia abajo.', 'Llevá el codo hacia la cadera, pegado al cuerpo.', 'Bajá en 2 a 3 segundos hasta estirar el brazo.'],
    [['Girar el torso para subir', 'los hombros quedan mirando al piso'], ['Tirar hacia el pecho', 'el recorrido va hacia la cadera'], ['Espalda redondeada', 'pecho afuera y abdomen firme']],
    'Tirá del codo: la mano es solo un gancho.'),
  'banco-lumbar': t(
    ['Regulá el apoyo para que quede justo debajo de la cadera: tiene que poder doblarse.', 'Talones trabados y piernas casi estiradas.', 'Brazos cruzados sobre el pecho.'],
    ['Bajá doblando la cadera, con la espalda larga.', 'Subí apretando los glúteos hasta quedar en línea recta.', 'Pausa de 1 segundo arriba.'],
    [['Pasarte hacia atrás al subir', 'frená cuando el cuerpo está recto'], ['Subir con impulso', 'hacelo lento; si sobra, sumá un disco en el pecho']],
    'Es un ejercicio de glúteos e isquios además de la zona lumbar: empujá la cadera contra el apoyo.'),
  'press-militar-maquina': t(
    ['Asiento regulado para que las manijas arranquen a la altura de los hombros o el mentón.', 'Espalda apoyada y abdomen firme.', 'Muñecas derechas.'],
    ['Empujá hacia arriba hasta casi estirar los codos.', 'No subas los hombros a las orejas.', 'Bajá en 2 a 3 segundos hasta la altura del mentón.'],
    [['Arquear la zona lumbar', 'bajá el peso y apretá el abdomen'], ['Codos muy hacia atrás', 'llevalos un poco adelante del cuerpo']],
    'Codos apenas adelante, no abiertos del todo: el hombro trabaja más cómodo.'),
  'press-militar-mancuernas': t(
    ['Respaldo casi vertical, espalda bien apoyada.', 'Subí las mancuernas a los hombros con ayuda de las rodillas.', 'Antebrazos verticales, codos apenas adelante.'],
    ['Empujá hacia arriba acercando las mancuernas, sin chocarlas.', 'Terminá con los brazos casi estirados sobre la cabeza.', 'Bajá lento hasta la altura de las orejas.'],
    [['Despegar la espalda baja', 'abdomen firme y menos peso'], ['Bajar de más o de menos', 'el punto justo es con el codo apenas debajo del hombro']],
    'El peso que anotás es el de una sola mancuerna.'),
  'vuelos-laterales': t(
    ['De pie, pies al ancho de la cadera.', 'Codos apenas doblados y fijos.', 'Torso apenas hacia adelante, hombros abajo.'],
    ['Subí los brazos hacia los costados, guiando con los codos.', 'Frená a la altura de los hombros.', 'Bajá en 2 a 3 segundos sin descansar abajo.'],
    [['Hamacar el cuerpo', 'usá menos peso: este ejercicio se hace liviano'], ['Subir por encima del hombro', 'más arriba trabaja el trapecio'], ['Encoger los hombros', 'pensá en alejar las manos, no en subirlas']],
    'Como si volcaras agua de una jarra: el codo va igual o más alto que la mano.'),
  'elevacion-lateral-polea': t(
    ['Polea abajo de todo, de costado a la máquina.', 'Tomá la manija con la mano más lejana: el cable cruza por delante.', 'La otra mano en la cintura o agarrada de la máquina.'],
    ['Subí el brazo hacia el costado con el codo apenas doblado.', 'Frená a la altura del hombro.', 'Bajá lento, dejando que el cable te lleve la mano por delante del cuerpo.'],
    [['Inclinar el torso para subir', 'quedate derecho y bajá una placa'], ['Bajar rápido', 'la polea tira todo el recorrido: aprovechala frenando']],
    'Hacé primero el lado más débil y repetí la misma cantidad con el otro.'),
  'vuelos-frontales': t(
    ['De pie, mancuernas delante de los muslos, palmas hacia vos.', 'Abdomen y glúteos firmes.', 'Codos apenas doblados.'],
    ['Subí los brazos hacia adelante hasta la altura de los hombros.', 'Pausa corta.', 'Bajá en 2 a 3 segundos.'],
    [['Tirarse hacia atrás', 'si necesitás impulso, es mucho peso'], ['Subir hasta la cabeza', 'alcanza con la altura del hombro']],
    'Los presses ya trabajan mucho esta parte del hombro: con poco volumen alcanza.'),
  'elevacion-frontal-polea': t(
    ['Polea abajo, de espaldas a la máquina, con el cable entre las piernas.', 'Barra tomada con las palmas hacia abajo.', 'Un paso adelante para que el cable quede tenso.'],
    ['Subí la barra hacia adelante hasta la altura de los hombros.', 'Pausa corta.', 'Bajá lento sin que las placas se apoyen.'],
    [['Arquear la espalda', 'apretá abdomen y glúteos'], ['Doblar los codos al subir', 'mantené siempre el mismo ángulo']],
    'Bajá una placa y ganá control: el hombro lo siente más.'),
  'encogimiento-hombro-barra': t(
    ['De pie, barra delante de los muslos.', 'Agarre al ancho de los hombros, brazos estirados.', 'Pecho alto y cuello largo.'],
    ['Subí los hombros derecho hacia las orejas.', 'Sostené 1 segundo arriba.', 'Bajá lento hasta estirar bien el trapecio.'],
    [['Girar los hombros en círculo', 'el recorrido es solo arriba y abajo'], ['Doblar los codos', 'los brazos son sogas: no tiran'], ['Adelantar la cabeza', 'mirá al frente, mentón neutro']],
    'La pausa arriba vale más que sumar discos.'),
  'curl-alternado': t(
    ['De pie, mancuernas a los costados.', 'Codos pegados al cuerpo.', 'Hombros atrás y abdomen firme.'],
    ['Subí una mancuerna girando la palma hacia arriba.', 'Apretá el bíceps arriba, sin adelantar el codo.', 'Bajá en 2 a 3 segundos y cambiá de brazo.'],
    [['Balancear el torso', 'apoyate contra una pared para probar: el peso correcto sale igual'], ['Empezar un brazo antes de terminar el otro', 'una mancuerna por vez']],
    'Una repetición por lado cuenta como una: contá igual los dos brazos.'),
  'curl-martillo': t(
    ['De pie, palmas mirándose entre sí.', 'Codos pegados al cuerpo.', 'Muñecas derechas.'],
    ['Subí las mancuernas sin girar las manos.', 'Frená cuando el antebrazo casi toca el brazo.', 'Bajá en 2 a 3 segundos hasta estirar.'],
    [['Mover los codos adelante', 'quedan quietos al costado'], ['Doblar la muñeca', 'mantenela en línea con el antebrazo']],
    'Trabaja también el antebrazo y el costado del brazo: suele salir con un poco más de peso.'),
  'curl-inclinado': t(
    ['Banco a unos 45–60°, espalda y cabeza apoyadas.', 'Brazos colgando derechos hacia el piso.', 'Palmas hacia adelante.'],
    ['Subí sin mover los codos hacia adelante.', 'Apretá arriba 1 segundo.', 'Bajá lento hasta estirar del todo.'],
    [['Adelantar los codos', 'el brazo queda siempre vertical'], ['Despegar los hombros', 'pecho alto contra el respaldo']],
    'El bíceps arranca estirado: usá menos peso que en el curl de pie.'),
  'curl-21': t(
    ['De pie, mancuernas livianas, palmas hacia adelante.', 'Codos pegados al cuerpo.', 'Son 21 repeticiones seguidas, sin descanso.'],
    ['7 de abajo hasta la mitad (90°).', '7 desde la mitad hasta arriba.', '7 completas, y al terminar sostené a 90° el tiempo que marque tu rutina.'],
    [['Elegir el peso del curl común', 'usá cerca de la mitad'], ['Apurar las últimas 7', 'si perdés el control, terminá ahí']],
    'La parte isométrica es quieta de verdad: codos a 90° y a respirar.'),
  'banco-scott': t(
    ['Asiento regulado para que las axilas queden sobre el borde del apoyo.', 'Brazos apoyados por completo.', 'Agarre con palmas hacia arriba.'],
    ['Subí hasta que el antebrazo quede casi vertical.', 'Apretá el bíceps 1 segundo.', 'Bajá en 3 segundos hasta casi estirar los codos.'],
    [['Estirar de golpe abajo', 'frená la bajada: ahí el codo está más expuesto'], ['Levantar los codos del apoyo', 'si se despegan, sobra peso']],
    'El apoyo no te deja hacer trampa: vas a mover menos peso, y está bien.'),
  'curl-invertido': t(
    ['De pie, barra con las palmas hacia abajo.', 'Manos al ancho de los hombros.', 'Codos pegados al cuerpo y muñecas derechas.'],
    ['Subí la barra sin doblar las muñecas.', 'Frená a la altura del pecho.', 'Bajá en 2 a 3 segundos.'],
    [['Muñecas caídas', 'mantené los nudillos en línea con el antebrazo'], ['Codos hacia afuera', 'acercalos al cuerpo']],
    'Si te molesta la muñeca, probá con una barra W.'),
  'curl-muneca': t(
    ['Sentado, antebrazos apoyados sobre los muslos.', 'Palmas hacia arriba, muñecas pasando las rodillas.', 'Mancuernas livianas.'],
    ['Dejá que la mano baje para estirar.', 'Subí solo la mano, sin mover el antebrazo.', 'Apretá 1 segundo arriba y bajá lento.'],
    [['Levantar los antebrazos', 'quedan pegados a los muslos'], ['Hacerlo rápido', 'es corto: 1 segundo arriba, 2 para bajar']],
    'Mejor muchas repeticiones con poco peso que pocas con mucho.'),
  'curl-muneca-invertido': t(
    ['Sentado, antebrazos apoyados sobre los muslos.', 'Palmas hacia abajo, muñecas pasando las rodillas.', 'Menos peso que con palmas hacia arriba.'],
    ['Dejá caer la mano.', 'Subí los nudillos hacia el techo.', 'Pausa corta y bajá lento.'],
    [['Usar el mismo peso que en el otro curl', 'este músculo es más chico: empezá con la mitad'], ['Ayudarse con el codo', 'solo se mueve la muñeca']],
    'Compensa todo lo que apretás en los ejercicios de tirón.'),
  'press-frances': t(
    ['Acostado, pies en el piso.', 'Barra sobre los hombros con los brazos estirados.', 'Agarre angosto, codos apuntando al techo.'],
    ['Doblá solo los codos y bajá la barra hacia la frente o apenas detrás.', 'Los brazos quedan casi quietos.', 'Extendé los codos sin trabarlos de golpe.'],
    [['Abrir los codos', 'mantenelos al ancho de los hombros'], ['Convertirlo en un press', 'el brazo no baja, solo el antebrazo']],
    'Si te molesta el codo, llevá la barra un poco más atrás de la cabeza y bajá el peso.', 'Tomá aire al bajar y soltalo al extender.'),
  fondera: t(
    ['Sentado con la espalda apoyada.', 'Manijas a los costados, codos hacia atrás.', 'Hombros abajo, lejos de las orejas.'],
    ['Empujá hacia abajo hasta casi estirar los codos.', 'Apretá el tríceps 1 segundo.', 'Subí lento hasta que los codos queden a unos 90°.'],
    [['Subir los hombros con el peso', 'frená antes: el codo no pasa la altura del hombro'], ['Abrir los codos', 'que apunten hacia atrás']],
    'Torso derecho para trabajar tríceps; inclinado hacia adelante suma pecho.'),
  'triceps-polea-barra': t(
    ['Polea arriba, un paso atrás de la máquina.', 'Codos pegados al cuerpo.', 'Torso apenas hacia adelante, abdomen firme.'],
    ['Extendé los codos hasta llevar la barra a los muslos.', 'Apretá 1 segundo abajo.', 'Subí lento hasta que el antebrazo pase apenas los 90°.'],
    [['Mover los codos', 'solo se mueve el antebrazo'], ['Empujar con el peso del cuerpo', 'bajá una placa y quedate quieto']],
    'Muñecas firmes: empujá con el talón de la mano.'),
  'sentadilla-smith': t(
    ['Barra sobre los trapecios, no sobre el cuello.', 'Pies al ancho de los hombros y un poco adelante de la barra.', 'Puntas apenas hacia afuera.'],
    ['Destrabá la barra y tomá aire.', 'Bajá llevando la cadera atrás y las rodillas hacia las puntas de los pies.', 'Llegá con los muslos paralelos al piso y subí empujando con todo el pie.'],
    [['Rodillas hacia adentro', 'empujalas hacia afuera todo el recorrido'], ['Talones que se levantan', 'adelantá un poco los pies'], ['Redondear la espalda abajo', 'bajá hasta donde la mantengas neutra']],
    'Aprendé a trabar la barra antes de cargar peso, y poné los topes de seguridad.', 'Tomá aire arriba, sostenelo al bajar y soltalo al subir.'),
  'sentadilla-isometrica': t(
    ['Espalda apoyada en la pared.', 'Pies al ancho de la cadera, a unos 45 cm de la pared.', 'Rodillas a 90°, arriba de los tobillos.'],
    ['Bajá deslizando la espalda hasta que los muslos queden paralelos al piso.', 'Empujá el piso con todo el pie.', 'Sostené el tiempo indicado respirando parejo.'],
    [['Apoyar las manos haciendo fuerza en los muslos', 'dejalas sueltas'], ['Rodillas que pasan los pies', 'alejá los pies de la pared'], ['Aguantar la respiración', 'inhalá y exhalá sin cortar']],
    'Si es demasiado, quedate un poco más arriba y sumá segundos cada semana.', 'Respirá parejo todo el tiempo, sin aguantar el aire.'),
  'prensa-45': t(
    ['Espalda y cadera bien apoyadas.', 'Pies al ancho de los hombros, en el centro de la plataforma.', 'Destrabá los seguros y agarrá las manijas.'],
    ['Bajá doblando las rodillas hacia los hombros.', 'Frená antes de que la cola se despegue del asiento.', 'Empujá con todo el pie, sin trabar las rodillas arriba.'],
    [['La cola se despega abajo', 'cortá el recorrido un poco antes'], ['Trabar las rodillas', 'dejalas siempre apenas dobladas'], ['Rodillas hacia adentro', 'siguen la línea de los pies']],
    'Pies más arriba: más glúteos e isquios. Más abajo: más cuádriceps.', 'Tomá aire al bajar y soltalo al empujar.'),
  'banca-cuadriceps': t(
    ['Respaldo regulado para que la rodilla quede en línea con el eje de la máquina.', 'Rodillo apoyado justo arriba del pie.', 'Agarrá las manijas.'],
    ['Extendé las rodillas hasta casi estirarlas.', 'Apretá el cuádriceps 1 segundo.', 'Bajá en 2 a 3 segundos.'],
    [['Patear con impulso', 'subí parejo y con pausa arriba'], ['Levantar la cola', 'agarrate de las manijas y bajá el peso']],
    'Si te molesta la rodilla, usá menos peso y cortá el recorrido donde no duela.'),
  'sillon-isquios': t(
    ['Rodilla alineada con el eje de la máquina.', 'Apoyo de arriba firme sobre los muslos.', 'Rodillo detrás de los tobillos.'],
    ['Llevá los talones hacia abajo y atrás.', 'Apretá 1 segundo al final.', 'Volvé lento hasta casi estirar las piernas.'],
    [['Despegar la espalda', 'quedate apoyado contra el respaldo'], ['Soltar la vuelta', 'frenarla en 2 a 3 segundos es la mitad del ejercicio']],
    'Es otra máquina que la camilla: no compares los pesos.'),
  'banca-isquios': t(
    ['Boca abajo, con las rodillas apenas afuera del borde.', 'Rodillo justo arriba del talón.', 'Cadera pegada a la camilla y manos en las manijas.'],
    ['Llevá los talones hacia los glúteos.', 'Apretá 1 segundo.', 'Bajá en 3 segundos sin apoyar el peso.'],
    [['Levantar la cadera', 'apretala contra la camilla o bajá el peso'], ['Cortar el recorrido', 'subí hasta pasar los 90°']],
    'Puntas de los pies hacia las canillas: se siente más el isquio.'),
  'peso-muerto-rumano': t(
    ['De pie, pies al ancho de la cadera.', 'Mancuernas delante de los muslos.', 'Hombros atrás, rodillas apenas dobladas.'],
    ['Llevá la cadera hacia atrás, como cerrando una puerta con la cola.', 'Bajá las mancuernas pegadas a las piernas, con la espalda recta.', 'Cuando sentís tirar los isquios, volvé empujando la cadera adelante.'],
    [['Redondear la espalda', 'pecho afuera; bajá solo hasta donde la mantengas recta'], ['Hacer una sentadilla', 'las rodillas casi no se mueven, se mueve la cadera'], ['Mancuernas lejos del cuerpo', 'tienen que rozar las piernas']],
    'El recorrido termina donde termina tu flexibilidad, no en el piso.', 'Tomá aire arriba, sostenelo al bajar y soltalo al subir.'),
  'hip-thrust': t(
    ['Omóplatos apoyados en el borde del banco.', 'Barra sobre la cadera, con una almohadilla.', 'Pies al ancho de la cadera; arriba, la canilla queda vertical.'],
    ['Empujá con los talones y subí la cadera.', 'Terminá con el torso paralelo al piso, apretando los glúteos 1 segundo.', 'Bajá lento sin apoyar del todo.'],
    [['Arquear la zona lumbar arriba', 'mentón al pecho y costillas abajo'], ['Empujar con las puntas', 'el peso va en los talones'], ['Pies muy lejos', 'trabajan más los isquios que los glúteos']],
    'La pausa arriba es la clave. Anotá el peso por lado de la barra.'),
  'patada-gluteos-polea': t(
    ['Tobillera en la polea baja, de frente a la máquina.', 'Manos apoyadas en la máquina, torso apenas inclinado.', 'Pierna de apoyo con la rodilla floja.'],
    ['Llevá la pierna hacia atrás empujando con el talón.', 'Frená cuando el glúteo aprieta, sin mover la espalda.', 'Volvé lento hacia adelante.'],
    [['Arquear la espalda para subir más', 'el recorrido es corto: lo hace la cadera'], ['Balancear la pierna', 'subí en 1 segundo, bajá en 2']],
    'Si lo sentís en la espalda baja y no en el glúteo, subí menos la pierna.'),
  'pantorrilla-sentado': t(
    ['Puntas de los pies en el apoyo, talones en el aire.', 'Almohadilla sobre los muslos, cerca de las rodillas.', 'Espalda derecha.'],
    ['Bajá los talones hasta sentir que estira.', 'Subí lo más alto que puedas.', 'Sostené 1 segundo arriba y bajá lento.'],
    [['Rebotar abajo', 'hacé una pausa en el estiramiento'], ['Recorrido corto', 'usá menos peso y llegá a los dos extremos']],
    'Con la rodilla doblada trabaja más el sóleo, la parte profunda de la pantorrilla.'),
  'banca-pantorrillas': t(
    ['Hombros debajo de las almohadillas.', 'Puntas de los pies en el escalón, talones en el aire.', 'Piernas estiradas sin trabar las rodillas.'],
    ['Bajá los talones por debajo del escalón.', 'Subí en puntas de pie lo más alto posible.', 'Sostené 1 segundo y bajá en 2.'],
    [['Doblar las rodillas para ayudarse', 'se mueve solo el tobillo'], ['Rebotar', 'pausa abajo y pausa arriba']],
    'Empujá con el dedo gordo: evita que el pie se vaya hacia afuera.'),
  'aductor-maquina': t(
    ['Sentado con la espalda apoyada.', 'Almohadillas del lado de adentro de las rodillas.', 'Abrí hasta un punto cómodo.'],
    ['Cerrá las piernas apretando las almohadillas.', 'Sostené 1 segundo.', 'Abrí en 2 a 3 segundos sin que el peso te gane.'],
    [['Abrir demasiado de entrada', 'empezá con un rango cómodo y sumá de a poco'], ['Cerrar de golpe', 'hacelo parejo, sin chocar']],
    'Los aductores se cargan fácil: subí el peso de a poco.'),
  'sillon-abductor': t(
    ['Sentado con la espalda apoyada.', 'Almohadillas del lado de afuera de las rodillas.', 'Pies en los apoyos.'],
    ['Abrí las piernas empujando con las rodillas.', 'Sostené 1 segundo abierto.', 'Cerrá en 2 a 3 segundos sin que se apoyen las placas.'],
    [['Hamacar el torso', 'quedate apoyado y bajá el peso'], ['Empujar con los pies', 'la fuerza sale del costado de la cadera']],
    'Trabaja el costado del glúteo, que te estabiliza la rodilla al caminar y en la sentadilla.'),
  'subir-bajar-step': t(
    ['Escalón a una altura en la que la rodilla no pase los 90°.', 'Pie entero apoyado arriba.', 'Torso derecho, mirada al frente.'],
    ['Empujá con el talón del pie de arriba.', 'Subí hasta estirar la cadera, sin impulsarte con el pie de abajo.', 'Bajá lento con la misma pierna y cambiá de lado.'],
    [['Impulsarse con la pierna de atrás', 'que casi no empuje: solo acompaña'], ['Rodilla hacia adentro', 'mantenela en línea con el pie'], ['Apoyar solo la punta', 'el talón va adentro del escalón']],
    'La bajada lenta es lo que más trabaja: contá 2 segundos.'),
  'abdominales-cortos': t(
    ['Boca arriba, rodillas dobladas y pies apoyados.', 'Manos detrás de la cabeza, sin tirar.', 'Zona lumbar pegada al piso.'],
    ['Acercá las costillas a la cadera.', 'Despegá solo los omóplatos.', 'Sostené 1 segundo y bajá lento.'],
    [['Tirar del cuello', 'dejá lugar para un puño entre el mentón y el pecho'], ['Subir hasta sentarse', 'es un recorrido corto']],
    'Soltá todo el aire arriba: el abdomen aprieta el doble.'),
  'abdominales-oblicuos': t(
    ['Boca arriba, rodillas dobladas.', 'Manos detrás de la cabeza, codos abiertos.', 'Zona lumbar pegada al piso.'],
    ['Subí girando el torso.', 'Llevá un codo hacia la rodilla contraria.', 'Bajá lento y cambiá de lado.'],
    [['Mover solo el codo', 'gira el hombro completo, no el brazo'], ['Tirar de la cabeza', 'las manos apenas la sostienen']],
    'Pensá en llevar la axila a la rodilla: el giro sale del torso.'),
  'abdominales-bisagra': t(
    ['Boca arriba, una pierna estirada y la otra doblada con el pie apoyado.', 'Brazos estirados detrás de la cabeza.', 'Zona lumbar contra el piso.'],
    ['Subí el torso y la pierna estirada al mismo tiempo.', 'Llevá las manos hacia el pie.', 'Bajá lento sin apoyar del todo la pierna.'],
    [['Impulsarse con los brazos', 'subí con el abdomen, los brazos acompañan'], ['Arquear la espalda al bajar', 'frená antes de que la lumbar se despegue']],
    'Si cuesta, doblá un poco la pierna que sube.'),
  'plancha-baja': t(
    ['Antebrazos en el piso, codos debajo de los hombros.', 'Pies al ancho de la cadera, en puntas.', 'Mirada al piso, cuello largo.'],
    ['Levantá la cadera hasta formar una línea de la cabeza a los talones.', 'Apretá glúteos y abdomen.', 'Sostené empujando el piso con los antebrazos.'],
    [['Cadera caída', 'apretá los glúteos; si no podés, terminá la serie'], ['Cola muy arriba', 'bajala hasta la línea de los hombros'], ['Aguantar el aire', 'respirá corto y parejo']],
    'Mejor 20 segundos perfectos que un minuto con la cadera caída.', 'Respirá parejo todo el tiempo, sin aguantar el aire.'),
  'plancha-alta': t(
    ['Manos debajo de los hombros, dedos abiertos.', 'Brazos estirados sin trabar.', 'Pies en puntas, piernas firmes.'],
    ['Formá una línea recta de la cabeza a los talones.', 'Empujá el piso y separá los omóplatos.', 'Sostené apretando abdomen y glúteos.'],
    [['Hundir el pecho entre los hombros', 'empujá el piso con las manos'], ['Cadera caída', 'llevá el ombligo hacia adentro y apretá la cola']],
    'Si te molestan las muñecas, hacela con los puños o los antebrazos.', 'Respirá parejo todo el tiempo, sin aguantar el aire.'),
  'plancha-subo-bajo': t(
    ['Arrancá en plancha baja, con los antebrazos en el piso.', 'Pies un poco más separados que en la plancha común.', 'Abdomen y glúteos firmes.'],
    ['Apoyá una mano y después la otra hasta estirar los brazos.', 'Bajá un codo y después el otro.', 'En la siguiente, empezá con la mano contraria.'],
    [['Balancear la cadera', 'separá más los pies y hacelo más lento'], ['Apoyar la mano lejos', 'va donde estaba el codo, debajo del hombro']],
    'Imaginá un vaso de agua sobre la espalda: no se tiene que volcar.', 'Soltá el aire al subir y no lo aguantes entre cambios.'),
  escaladores: t(
    ['Plancha alta: manos debajo de los hombros.', 'Cuerpo en línea recta.', 'Abdomen firme antes de empezar.'],
    ['Llevá una rodilla hacia el pecho.', 'Volvé el pie atrás y cambiá de pierna.', 'Mantené la cadera a la misma altura todo el tiempo.'],
    [['Cola hacia arriba', 'bajá la velocidad y volvé a la línea recta'], ['Hombros detrás de las manos', 'mantenelos justo arriba']],
    'Primero la forma, después la velocidad.', 'Respirá con ritmo, sin aguantar el aire.'),
};
