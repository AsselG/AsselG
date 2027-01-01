/** A school class whose families find each other through one private link. */
export interface GroupMember { id: string; joinedAt: string }
export interface Group { id: string; name: string; inviteToken: string; createdAt: string; members: GroupMember[] }

export const isMember = (g: Group, familyId: string) => g.members.some((m) => m.id === familyId);
