export type User = { id: string; name: string; email: string };
type CeremonySummary = {
  id: number;
  name: string;
  phase: string;
  canManage: boolean;
};
export type Category = {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  types: string[];
  theme: number;
  included: number;
  voteLimit: number;
  upvotes: number;
  upvoted: boolean;
  entryCount: number;
  eligibleCount: number;
  creator: string;
};
export type Asset = { id: string; name: string; type: string; size: number };
export type Entry = {
  id: string;
  kind: string | null;
  duplicate: boolean;
  categoryId: string;
  title: string;
  nominee: string;
  text: string;
  description: string;
  userId: string;
  createdAt: number;
  author: string;
  assets: Asset[];
  votes?: number;
};
export type AppState = {
  user: User | null;
  ceremonies: CeremonySummary[];
  joined: boolean;
  invitation: { ceremonyId: number; name: string } | null;
  ceremony:
    | (CeremonySummary & {
        endsAt: number | null;
        revealed: number;
      })
    | null;
  categories: Category[];
  entries: Entry[];
  duplicateEntries?: Entry[];
  members?: Pick<User, "id" | "name">[];
  votes: Record<string, string[]>;
  providers: { google: boolean; apple: boolean };
  linked: string[];
  stats: { members: number; entries: number; votes: number };
};
export const STARTERS = [
  {
    title: "Main Character Energy",
    description:
      "For the person who turned an ordinary day into a whole production.",
    types: ["video"],
    theme: 0,
  },
  {
    title: "Quote of the Year",
    description:
      "They said it. We haven't stopped repeating it. Immortalize the one-liners.",
    types: ["text"],
    theme: 1,
  },
  {
    title: "Best Plot Twist",
    description:
      "The moment absolutely nobody saw coming. You had to be there.",
    types: ["video"],
    theme: 2,
  },
  {
    title: "Camera Roll Hall of Fame",
    description:
      "One photo. A thousand stories. The shots that deserve a permanent spot.",
    types: ["image"],
    theme: 3,
  },
  {
    title: "Certified Chaos",
    description:
      "Questionable decisions. Unforgettable memories. Zero regrets. Probably.",
    types: ["video"],
    theme: 4,
  },
  {
    title: "Group Chat MVP",
    description:
      "For the person keeping the plans, the memes, and the whole group alive.",
    types: ["image"],
    theme: 5,
  },
];
