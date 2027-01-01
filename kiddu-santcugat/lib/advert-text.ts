import type { Lang } from './types';

export interface AdvertText {
  /** The question, in the two lines it is shown in. */
  ask: [string, string]; lead: string; open: string; free: string;
  play: string; pause: string; film: string;
  now: string; nowText: (n: number) => string; next: string; all: string;
  plan: string; planText: string; planAlt: string;
  party: string; partyText: string; partyAlt: string; partyLink: string; made: string;
  pass: string; passText: string; share: string; message: string;
}

/** The page parents send to other parents (app/[lang]/hola). The families and the birthday in its pictures are invented. */
export const ADVERT: Record<Lang, AdvertText> = {
  ca: {
    ask: ['Què fem', 'avui?'],
    lead: 'KiDDU et mostra en un mapa què podeu fer amb nens i nenes a Sant Cugat, i quins amics s’hi apunten.',
    open: 'Mira aquest cap de setmana', free: 'Sense compte i sense app.',
    play: 'Mira la demo', pause: 'Atura el vídeo', film: 'Demostració de 28 segons, sense so: un nen pregunta què fan avui, el mapa mostra els plans del cap de setmana, tres famílies responen i un aniversari s’organitza en una sola pàgina.',
    now: 'Ara mateix al mapa', nowText: (n) => `${n} ${n === 1 ? 'cosa' : 'coses'} per fer aquest cap de setmana`, next: 'El que ve ara', all: 'Obre el mapa',
    plan: 'Fes-ne un pla amb amics', planText: 'Tria una activitat i envia l’enllaç. Cada família respon amb un toc.', planAlt: 'Un pla a KiDDU: tres famílies hi van i una potser',
    party: 'Aniversaris sense 47 missatges', partyText: 'Una sola pàgina amb qui ve, què menja cadascú i les al·lèrgies, que els convidats no veuen.', partyAlt: 'Invitació d’exemple a KiDDU: el Nil fa 6 anys', partyLink: 'Crea una invitació', made: 'Les famílies i l’aniversari són inventats.',
    pass: 'Coneixes algú que cada divendres pregunta el mateix?', passText: 'KiDDU és útil quan hi ha els teus amics. Passa-ho al grup de la classe.', share: 'Envia-ho per WhatsApp', message: 'Mira KiDDU: què fer amb nens a Sant Cugat i qui s’hi apunta.',
  },
  es: {
    ask: ['¿Qué hacemos', 'hoy?'],
    lead: 'KiDDU te muestra en un mapa qué podéis hacer con niños y niñas en Sant Cugat, y qué amigos se apuntan.',
    open: 'Mira este fin de semana', free: 'Sin cuenta y sin app.',
    play: 'Ver la demo', pause: 'Parar el vídeo', film: 'Demostración de 28 segundos, sin sonido: un niño pregunta qué hacen hoy, el mapa muestra los planes del fin de semana, tres familias responden y un cumpleaños se organiza en una sola página.',
    now: 'Ahora mismo en el mapa', nowText: (n) => `${n} ${n === 1 ? 'cosa' : 'cosas'} que hacer este fin de semana`, next: 'Lo próximo', all: 'Abrir el mapa',
    plan: 'Haz un plan con amigos', planText: 'Elige una actividad y envía el enlace. Cada familia responde con un toque.', planAlt: 'Un plan en KiDDU: tres familias van y una quizás',
    party: 'Cumpleaños sin 47 mensajes', partyText: 'Una sola página con quién viene, qué come cada uno y las alergias, que los invitados no ven.', partyAlt: 'Invitación de ejemplo en KiDDU: Nil cumple 6', partyLink: 'Crea una invitación', made: 'Las familias y el cumpleaños son inventados.',
    pass: '¿Conoces a alguien que cada viernes pregunta lo mismo?', passText: 'KiDDU es útil cuando están tus amigos. Pásalo al grupo de la clase.', share: 'Enviar por WhatsApp', message: 'Mira KiDDU: qué hacer con niños en Sant Cugat y quién se apunta.',
  },
  en: {
    ask: ['What are we', 'doing today?'],
    lead: 'KiDDU shows you things to do with children in Sant Cugat on one map, and which friends are in.',
    open: 'See this weekend', free: 'No account and no app.',
    play: 'Watch the demo', pause: 'Pause the video', film: 'A 28-second demo without sound: a child asks what they are doing today, the map shows the weekend’s plans, three families answer, and a birthday is organised on one page.',
    now: 'On the map right now', nowText: (n) => `${n} ${n === 1 ? 'thing' : 'things'} to do this weekend`, next: 'Coming up', all: 'Open the map',
    plan: 'Make it a plan with friends', planText: 'Pick an activity and send the link. Each family answers with one tap.', planAlt: 'A plan in KiDDU: three families are going and one might',
    party: 'Birthdays without 47 messages', partyText: 'One page with who’s coming, who eats what, and allergies, which guests don’t see.', partyAlt: 'An example invitation in KiDDU: Nil is turning 6', partyLink: 'Create an invitation', made: 'The families and the birthday are invented.',
    pass: 'Know someone who asks the same thing every Friday?', passText: 'KiDDU gets useful when your friends are on it. Pass it on to the class group.', share: 'Send on WhatsApp', message: 'Have a look at KiDDU: what to do with children in Sant Cugat, and who’s in.',
  },
};
