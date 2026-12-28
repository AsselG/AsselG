import type { Lang } from './types';

export const UNREAD = 47;

interface IntroText {
  eyebrow: string; title: string; titleAccent: string; lead: string; create: string; explore: string; noAccount: string;
  chatName: string; chat: string[]; tidy: string; again: string;
  cardTitle: string; when: string; coming: string; pizza: string; pasta: string; allergy: string;
  whoTitle: string; whoAccent: string; party: string; partyText: string; plan: string; planText: string; casal: string; casalText: string;
  forget: string; forgetText: (days: number) => string; forgetLink: string;
}

/** The introduction for new visitors (components/Intro.tsx). The chat and the party in it are invented. */
export const INTRO: Record<Lang, IntroText> = {
  en: {
    eyebrow: 'For families in Sant Cugat', title: 'It takes a village.', titleAccent: `Not ${UNREAD} messages.`,
    lead: "Send one link for your child's birthday. See who's coming and who eats what, without scrolling through a chat.",
    create: 'Create an invitation', explore: 'See the map', noAccount: 'No account and no app, for you or your guests.',
    chatName: "Nil's birthday 🎂", chat: ['Which day was it? 😅', 'Ona is coming!', 'Where is it again??', 'Can his sister come too?', '👍', 'Pasta for Biel please', 'Sorry, wrong group 🙈', 'What time is pick-up?'],
    tidy: 'Tidy it up', again: 'Back to the chat',
    cardTitle: 'Nil is turning 6!', when: 'Example · Saturday, 11:00', coming: 'children coming', pizza: 'pizza', pasta: 'pasta', allergy: '1 allergy note, not shown to guests',
    whoTitle: "Any list can tell you what's on.", whoAccent: "Kiddu tells you who's in.",
    party: 'Birthdays without the group chat', partyText: 'Families answer, choose the food and ask questions in one place.',
    plan: 'Playdates that happen', planText: 'Pick a place, share the plan, and see which friends can make it.',
    casal: 'Summer weeks, together', casalText: 'Spot the weeks with no casal yet, and the friends going the same week if they share it.',
    forget: 'Made to forget', forgetText: (n) => `A birthday page and all its answers are deleted ${n} days after the party. No tracking cookies, and your location stays on your phone.`,
    forgetLink: 'What we keep, and for how long',
  },
  ca: {
    eyebrow: 'Per a famílies de Sant Cugat', title: 'Per educar cal tot un poble.', titleAccent: `No ${UNREAD} missatges.`,
    lead: 'Envia un sol enllaç per a l’aniversari. Mira qui ve i què menja cadascú, sense buscar-ho pel xat.',
    create: 'Crea una invitació', explore: 'Mira el mapa', noAccount: 'Sense compte ni aplicació, ni per a tu ni per als convidats.',
    chatName: 'Aniversari del Nil 🎂', chat: ['Quin dia era? 😅', 'L’Ona ve!', 'On era, això??', 'Pot venir la germana?', '👍', 'Pasta per al Biel, si us plau', 'Perdó, grup equivocat 🙈', 'A quina hora els recollim?'],
    tidy: 'Posa-hi ordre', again: 'Torna al xat',
    cardTitle: 'El Nil fa 6 anys!', when: 'Exemple · dissabte, 11:00', coming: 'nens i nenes venen', pizza: 'pizza', pasta: 'pasta', allergy: '1 nota d’al·lèrgia, que els convidats no veuen',
    whoTitle: 'Qualsevol llista et diu què hi ha.', whoAccent: 'Kiddu et diu qui hi va.',
    party: 'Aniversaris sense grup de xat', partyText: 'Les famílies responen, trien el menjar i pregunten en un sol lloc.',
    plan: 'Trobades que es fan', planText: 'Tria un lloc, comparteix el pla i mira quins amics hi poden anar.',
    casal: 'Setmanes d’estiu, plegats', casalText: 'Veus quines setmanes encara no tenen casal i quins amics hi van la mateixa setmana, si ho comparteixen.',
    forget: 'Fet per oblidar', forgetText: (n) => `La pàgina d’un aniversari i totes les respostes s’esborren ${n} dies després de la festa. Sense galetes de seguiment, i la teva ubicació no surt del mòbil.`,
    forgetLink: 'Què guardem i durant quant de temps',
  },
  es: {
    eyebrow: 'Para familias de Sant Cugat', title: 'Para educar hace falta una tribu.', titleAccent: `No ${UNREAD} mensajes.`,
    lead: 'Envía un solo enlace para el cumpleaños. Mira quién viene y qué come cada uno, sin buscarlo por el chat.',
    create: 'Crea una invitación', explore: 'Ver el mapa', noAccount: 'Sin cuenta ni aplicación, ni para ti ni para los invitados.',
    chatName: 'Cumple de Nil 🎂', chat: ['¿Qué día era? 😅', '¡Ona viene!', '¿Dónde era??', '¿Puede venir su hermana?', '👍', 'Pasta para Biel, por favor', 'Perdón, grupo equivocado 🙈', '¿A qué hora los recogemos?'],
    tidy: 'Pon orden', again: 'Volver al chat',
    cardTitle: '¡Nil cumple 6!', when: 'Ejemplo · sábado, 11:00', coming: 'niños y niñas vienen', pizza: 'pizza', pasta: 'pasta', allergy: '1 nota de alergia, que los invitados no ven',
    whoTitle: 'Cualquier lista te dice qué hay.', whoAccent: 'Kiddu te dice quién va.',
    party: 'Cumpleaños sin grupo de chat', partyText: 'Las familias responden, eligen la comida y preguntan en un solo sitio.',
    plan: 'Quedadas que salen', planText: 'Elige un sitio, comparte el plan y mira qué amigos pueden ir.',
    casal: 'Semanas de verano, juntos', casalText: 'Ves qué semanas aún no tienen casal y qué amigos van la misma semana, si lo comparten.',
    forget: 'Hecho para olvidar', forgetText: (n) => `La página de un cumpleaños y todas las respuestas se borran ${n} días después de la fiesta. Sin cookies de seguimiento, y tu ubicación no sale del móvil.`,
    forgetLink: 'Qué guardamos y durante cuánto tiempo',
  },
};
