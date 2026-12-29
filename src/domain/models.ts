export type Attachment = { id: string; kind: 'image' | 'audio'; file: string; duration: number | null };
export type Mention = { person_id: string | null; start: number; label: string };
export type Activity = {
  id: string; title: string | null; body: string; occurred: number; created: number; modified: number;
  mood: string | null; category: string | null; favourite: number; pinned: number;
};
export type ActivityDetail = Activity & { tags: string[]; attachments: Attachment[]; mentions: Mention[] };
export type Person = {
  id: string; name: string; nickname: string | null; photo: string | null; category: string | null;
  birthday: string | null; phone: string | null; email: string | null; details: string | null;
  interests: string | null; likes: string | null; dislikes: string | null; occupation: string | null;
  location: string | null; rank: number | null; favourite: number; archived: number;
  created: number; modified: number;
};
export type PersonSummary = Person & { last: number | null; count: number };
export type Note = { id: string; person_id: string; body: string; created: number; modified: number };
export type Interaction = {
  id: string; person_id: string; occurred: number; kind: string | null;
  body: string | null; activity_id: string | null;
};
export type CustomField = { label: string; value: string };
