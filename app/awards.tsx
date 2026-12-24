"use client";

import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Trophy,
  LayoutGrid,
  Image as ImageIcon,
  Vote,
  Sparkles,
  Plus,
  ChevronUp,
  ChevronDown,
  Search,
  X,
  Film,
  Type,
  Settings2,
  CircleHelp,
  LogOut,
  Check,
  Clock3,
  Users,
  Upload,
  Camera,
  Quote,
  Zap,
  Flame,
  MessagesSquare,
  Star,
  Play,
  ChevronRight,
  LockKeyhole,
  CheckCircle2,
  LoaderCircle,
  Menu,
  Link2,
  Trash2,
} from "lucide-react";
import {
  STARTERS,
  type AppState,
  type Asset,
  type Category,
  type Entry,
} from "@/lib/types";
import {
  MAX_FILE_BYTES,
  NOMINATION_KINDS,
  attachmentError,
  nominationError,
  nominationKind,
  uploadAccept,
} from "@/lib/nomination";
import { readApiResponse } from "@/lib/api-response";
import { voteProgress } from "@/lib/ballot";
import { ceremonyViews } from "@/lib/navigation";
import { invitationQuery, selectionQuery } from "@/lib/invitations";
import { CeremonyPresentation } from "./ceremony-presentation";
import { LanguageSelect, useLanguage } from "./language";
import { translate, translateError } from "@/lib/language";

const FORMAT_ICONS = { image: ImageIcon, video: Film, text: Type };
const COVER_ICONS = [Star, Quote, Zap, Camera, Flame, MessagesSquare];
const THEME_LABELS = ["Lilac", "Peach", "Lime", "Sky", "Butter", "Rose"];
const ModalNoticeContext = createContext<{
  text: string;
  error: boolean;
} | null>(null);
const INITIAL: AppState = {
  user: null,
  ceremonies: [],
  joined: false,
  invitation: null,
  ceremony: null,
  categories: [],
  entries: [],
  votes: {},
  providers: { google: false, apple: false },
  linked: [],
  stats: { members: 0, entries: 0, votes: 0 },
};

/** Sends an authenticated mutation to the app API.
 * @param path API action.
 * @param values JSON payload or multipart upload.
 * @returns Parsed response payload.
 * @throws Error With the server's safe failure message.
 */
async function api<T = Record<string, unknown>>(
  path: string,
  values: object | FormData = {},
): Promise<T> {
  const response = await fetch(
    `/api/${path}${selectionQuery(window.location.search)}`,
    {
      method: "POST",
      headers:
        values instanceof FormData
          ? {}
          : { "Content-Type": "application/json" },
      body: values instanceof FormData ? values : JSON.stringify(values),
    },
  );
  return readApiResponse<T>(response);
}

/** Shows an accessible modal with native focus trapping and escape handling.
 * @param title Accessible dialog title.
 * @param children Dialog content.
 * @param close Dismissal callback.
 * @param wide Whether to use a wider content panel.
 * @returns Native modal dialog.
 */
function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const { language, t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const notice = useContext(ModalNoticeContext);
  const error = notice?.error ? notice.text : "";
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""}`}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <h2 id="dialog-title">{title}</h2>
          <button
            className="icon-button"
            onClick={close}
            aria-label={t("Close dialog")}
          >
            <X size={20} />
          </button>
        </div>
        {notice && (
          <div
            ref={errorRef}
            className={`modal-notice ${notice.error ? "modal-error" : "modal-success"}`}
            role={notice.error ? "alert" : "status"}
          >
            {notice.error ? (
              <CircleHelp size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
            <span>
              {notice.error
                ? translateError(language, notice.text)
                : t(notice.text)}
            </span>
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}

/** Draws the ceremony's trophy illustration.
 * @param className Optional styling class.
 * @returns Decorative vector trophy.
 */
function TrophyArt({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 250 250"
      fill="none"
      aria-hidden="true"
    >
      <ellipse cx="128" cy="225" rx="71" ry="9" fill="#49316a" opacity=".12" />
      <path
        d="M80 63H48v22c0 29 17 46 43 46M168 63h33v22c0 29-18 46-44 46"
        stroke="#b97e1a"
        strokeWidth="12"
      />
      <path d="M82 43h86v64c0 32-18 54-43 54s-43-22-43-54V43Z" fill="#e5ab3d" />
      <path
        d="M82 43h28v64c0 27 7 43 21 53-28 5-49-20-49-53V43Z"
        fill="#f7cd71"
      />
      <path
        d="M156 43h12v64c0 28-14 49-34 53 16-17 22-36 22-59V43Z"
        fill="#c98b24"
      />
      <path d="M121 156h10v39h-10z" fill="#c98b24" />
      <path d="M104 190h44l8 16H96l8-16Z" fill="#e5ab3d" />
      <rect x="89" y="205" width="74" height="17" rx="4" fill="#382b46" />
      <rect x="111" y="210" width="30" height="7" rx="1" fill="#e5ab3d" />
      <path
        d="m126 69 7 14 16 2-12 12 3 16-14-8-14 8 3-16-12-12 16-2 7-14Z"
        fill="#fff1bf"
      />
      <path
        d="m45 149 4 10 11 3-11 4-4 10-4-10-10-4 10-3 4-10ZM201 21l4 11 11 3-11 4-4 11-4-11-11-4 11-3 4-11Z"
        fill="#7755ad"
      />
      <path
        d="m194 160 11 9m-145-144 5 12m144 86 12-3M40 97l-12-4"
        stroke="#a88bcd"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="49" cy="58" r="3" fill="#7755ad" />
      <circle cx="196" cy="204" r="4" fill="#e0ac42" />
    </svg>
  );
}

/** Creates a distinctive illustration for each category theme.
 * @param theme Palette and illustration index.
 * @returns Decorative cover artwork.
 */
function CategoryArt({ theme }: { theme: number }) {
  const Icon = COVER_ICONS[theme % 6];
  return (
    <div className={`category-art theme-${theme % 6}`} aria-hidden="true">
      <span className="art-orbit orbit-one" />
      <span className="art-orbit orbit-two" />
      <div className="art-sticker">
        <Icon size={57} strokeWidth={1.5} />
      </div>
      <Sparkles className="art-sparkle" size={28} strokeWidth={1.2} />
      <span className="art-small-star">✳</span>
      <span className="art-corner">FRIENDSHIP AWARDS</span>
    </div>
  );
}

/** Renders the recognizable mark for an account provider.
 * @param provider Sign-in provider.
 * @returns Decorative provider mark.
 */
function ProviderMark({ provider }: { provider: "google" | "apple" }) {
  if (provider === "google")
    return (
      <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.03 46.98 31.87 46.98 24.55Z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59A14.41 14.41 0 0 1 9.75 24c0-1.59.27-3.13.78-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
        />
      </svg>
    );
  return (
    <svg
      width="17"
      height="19"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.05 12.54c.03 3.25 2.85 4.34 2.88 4.35-.02.08-.45 1.55-1.48 3.07-.89 1.31-1.81 2.62-3.27 2.65-1.43.03-1.89-.85-3.53-.85-1.63 0-2.14.82-3.5.88-1.41.05-2.48-1.42-3.38-2.73C2.93 17.23 1.5 12.34 3.39 9.04a5.24 5.24 0 0 1 4.45-2.7c1.39-.03 2.69.94 3.53.94.84 0 2.42-1.17 4.08-1 .7.03 2.67.28 3.93 2.12-.1.06-2.35 1.37-2.33 4.14ZM14.36 4.5c.75-.91 1.26-2.18 1.12-3.45-1.08.04-2.39.72-3.17 1.63-.7.8-1.31 2.09-1.15 3.32 1.2.09 2.43-.61 3.2-1.5Z" />
    </svg>
  );
}

/** Shows personal vote usage on a category card or in its ballot.
 * @param props Category and the signed-in participant's selections.
 * @returns Labeled vote counts and a visual progress indicator.
 */
function VoteProgress(props: { category: Category; votes: AppState["votes"] }) {
  const { t } = useLanguage();
  const { category, votes } = props;
  const { used, remaining, complete } = voteProgress(category, votes);
  return (
    <div
      className={`vote-progress ${complete ? "complete" : used ? "partial" : ""}`}
    >
      <div>
        <span>
          {complete && <CheckCircle2 size={15} />}
          {used
            ? t("{used} of {total} used", { used, total: category.voteLimit })
            : t("Not started")}
        </span>
        <strong>
          {remaining === 1
            ? t("1 vote left")
            : t("{count} votes left", { count: remaining })}
        </strong>
      </div>
      <div className="vote-track" aria-hidden="true">
        <div style={{ width: `${(100 * used) / category.voteLimit}%` }} />
      </div>
    </div>
  );
}

/** Displays the full nomination, voting, and ceremony experience.
 * @returns Interactive awards application.
 */
export default function Awards() {
  const { language, t } = useLanguage();
  const [data, setData] = useState<AppState>(INITIAL);
  const [loaded, setLoaded] = useState(false);
  const [requestedView, setView] = useState("categories");
  const [modal, setModal] = useState("");
  const previousModal = useRef("");
  const previousAward = useRef<AppState["ceremony"]>(null);
  const [selected, setSelected] = useState<Category | null>(null);
  const [search, setSearch] = useState("");
  const [filterChoice, setFilter] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [sort, setSort] = useState("newest");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [mobile, setMobile] = useState(false);
  const mobileMenuButton = useRef<HTMLButtonElement>(null);
  const mobileCloseButton = useRef<HTMLButtonElement>(null);
  const [theme, setTheme] = useState(0);
  const [inviteUrl, setInviteUrl] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [adminIds, setAdminIds] = useState<string[]>([]);
  const [presentingAwardId, setPresentingAwardId] = useState<number | null>(
    null,
  );
  const [now, setNow] = useState(Date.now);
  const [loadError, setLoadError] = useState("");

  /** Refreshes authoritative server state without replacing useful data on failure.
   * @param polling Whether a background refresh should leave the saved award unchanged.
   * @returns Resolves after the state has refreshed.
   * @throws Error When the state cannot be fetched.
   */
  const refresh = useCallback(async (polling = false) => {
    let query = selectionQuery(window.location.search);
    let response = await fetch(`/api/state${query}`, {
      cache: "no-store",
      headers: polling ? { "X-Award-Poll": "1" } : undefined,
    });
    if (selectionQuery(window.location.search) !== query) return;
    if (response.status === 404 && query.startsWith("?award=")) {
      if (query !== `?award=${previousAward.current?.id}`)
        setNotice({ text: "This ceremony could not be found.", error: true });
      clearAwardSelection();
      query = "";
      response = await fetch("/api/state", { cache: "no-store" });
    }
    const state = await readApiResponse<AppState>(
      response,
      "The ceremony could not be loaded.",
    );
    if (selectionQuery(window.location.search) !== query) return;
    if (
      state.user &&
      state.joined &&
      state.ceremony &&
      query !== `?award=${state.ceremony.id}`
    ) {
      const url = new URL(window.location.href);
      url.searchParams.delete("invite");
      url.searchParams.set("award", String(state.ceremony.id));
      history.replaceState({}, "", url);
    }
    const previous = previousAward.current;
    const current = state.ceremony;
    previousAward.current = current;
    if (previous?.id !== current?.id || previous?.phase !== current?.phase) {
      setFilter("");
      setSearch("");
    }
    if (previous?.id !== current?.id) {
      setInviteUrl("");
      setView(
        ceremonyViews(!!current?.canManage, current?.phase ?? "nominations")[0],
      );
    }
    if (current?.canManage && current.phase === "nominations") {
      const eligible = new Set(
        state.categories.filter((c) => c.eligibleCount > 0).map((c) => c.id),
      );
      setAdminIds((existing) => existing.filter((id) => eligible.has(id)));
    }
    setData(state);
    setLoaded(true);
    setLoadError("");
  }, []);

  useEffect(() => {
    refresh().catch((e) => {
      setLoadError(e.message);
      setLoaded(true);
    });
    const timer = setInterval(() => refresh(true).catch(() => {}), 20000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const params = new URLSearchParams(window.location.search);
    if (params.has("auth_error"))
      setNotice({ text: params.get("auth_error")!, error: true });
    else if (params.has("linked"))
      setNotice({
        text: "Your account is linked. You're all set.",
        error: false,
      });
    if (
      params.has("auth_error") ||
      params.has("linked") ||
      params.has("welcome")
    ) {
      const url = new URL(window.location.href);
      for (const key of ["auth_error", "linked", "welcome"])
        url.searchParams.delete(key);
      history.replaceState({}, "", url);
    }
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [refresh]);
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (mobile) mobileCloseButton.current?.focus();
  }, [mobile]);
  const admin = data.ceremony?.canManage ?? false;
  const phase =
    data.ceremony?.phase === "voting" &&
    data.ceremony.endsAt &&
    now >= data.ceremony.endsAt
      ? "closed"
      : data.ceremony?.phase ?? "nominations";
  const open = phase === "nominations";
  const allowedViews = ceremonyViews(admin, phase);
  const view = allowedViews.includes(requestedView)
    ? requestedView
    : allowedViews[0];
  const workspaceReady = Boolean(data.user && data.ceremony && data.joined);
  const categories = useMemo(() => {
    if (language === "en") return data.categories;
    return data.categories.map((category) => {
      const starter = STARTERS.find(
        ({ title, description }) =>
          title === category.title && description === category.description,
      );
      return starter
        ? {
            ...category,
            title: translate(language, starter.title),
            description: translate(language, starter.description),
          }
        : category;
    });
  }, [data.categories, language]);
  useEffect(() => {
    if (previousModal.current !== modal) {
      setNotice((current) => (modal || current?.error ? null : current));
      previousModal.current = modal;
    }
  }, [modal]);
  const activeCategory = categories.find(
    (category) => category.id === selected?.id,
  );
  const categoryCounts = activeCategory && (
    <>
      {activeCategory.entryCount}{" "}
      {t(activeCategory.entryCount === 1 ? "entry" : "entries")} ·{" "}
      {activeCategory.upvotes} {t(activeCategory.upvotes === 1 ? "like" : "likes")}
    </>
  );
  const visibleEntries =
    modal === "detail" && activeCategory
      ? data.entries.filter((entry) => entry.categoryId === activeCategory.id)
      : [];
  const canDeleteCategory =
    open &&
    activeCategory &&
    (admin || activeCategory.creatorId === data.user?.id);
  const reviewEntries = new Map<string, Entry[]>();
  if (admin && modal === "review") {
    for (const entry of [...data.entries, ...(data.duplicateEntries ?? [])]) {
      const group = reviewEntries.get(entry.categoryId) ?? [];
      group.push(entry);
      reviewEntries.set(entry.categoryId, group);
    }
  }
  const ballotCategories = categories.filter((c) => c.included);
  const voting = view === "voting";
  const filter = filterChoice || (voting ? "remaining" : "all");
  const completed = new Set(
    ballotCategories
      .filter((category) => voteProgress(category, data.votes).complete)
      .map((category) => category.id),
  );
  const pending = ballotCategories.length - completed.size;
  const tabs = [
    ...(voting
      ? [
          { id: "remaining", label: t("Votes left"), count: pending },
          { id: "complete", label: t("Completed"), count: completed.size },
        ]
      : []),
    {
      id: "all",
      label: t("All categories"),
      count: voting ? ballotCategories.length : categories.length,
    },
    ...(!voting ? [{ id: "popular", label: t("Most loved") }] : []),
    { id: "mine", label: t("By you") },
  ];
  const visibleCategories = (voting ? ballotCategories : categories)
    .filter(
      (c) =>
        c.title.toLowerCase().includes(search.toLowerCase()) &&
        (filter !== "mine" || c.creatorId === data.user?.id) &&
        (filter !== "remaining" || !completed.has(c.id)) &&
        (filter !== "complete" || completed.has(c.id)),
    )
    .sort((a, b) =>
      sort === "popular" || filter === "popular" ? b.upvotes - a.upvotes : 0,
    );
  const remaining = data.ceremony?.endsAt
    ? Math.max(0, data.ceremony.endsAt - now)
    : 0;
  const countdown = t("{days}d {hours}h {minutes}m", {
    days: Math.floor(remaining / 86400000),
    hours: Math.floor(remaining / 3600000) % 24,
    minutes: Math.floor(remaining / 60000) % 60,
  });
  const formats = activeCategory?.types ?? [];
  const acceptsText = formats.includes("text");
  const accept = uploadAccept(formats);
  const uploadLabel = formats.includes("image")
    ? formats.includes("video")
      ? t("Upload one image or video")
      : t("Upload one image")
    : t("Upload one video");

  /** Runs a user action and refreshes the ceremony with visible error feedback.
   * @param action Async mutation to execute.
   * @param message Optional success message.
   * @returns Whether the action succeeded.
   */
  async function run(
    action: () => Promise<unknown>,
    message = "",
  ): Promise<boolean> {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      await refresh();
      if (message) setNotice({ text: message, error: false });
      return true;
    } catch (e) {
      setNotice({
        text: e instanceof Error ? e.message : "Please try again.",
        error: true,
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Opens an action after resolving account authentication.
   * @param name Requested modal.
   * @param category Optional category context.
   */
  function launch(name: string, category?: Category) {
    setDeletingId("");
    setNotice(null);
    setMobile(false);
    if (category) {
      setSelected(category);
    } else if (name === "entry") {
      setSelected(null);
    }
    setFiles([]);
    if (!data.user && !["help", "login", "signup", "join-link"].includes(name))
      setModal("login");
    else setModal(name);
  }

  /** Navigates within the current award without reloading the app or changing its URL.
   * @param destination Active award view to display.
   */
  function openAwardView(destination: string) {
    setView(destination);
    setMobile(false);
    setSearch("");
    setFilter("");
    window.scrollTo(0, 0);
  }

  /** Closes the mobile drawer and returns focus to its trigger. */
  function closeMobileNavigation() {
    setMobile(false);
    mobileMenuButton.current?.focus();
  }

  /** Registers or signs in an account, retaining its invitation destination.
   * @param event Authentication form submission.
   * @returns Resolves after authentication completes.
   */
  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const mode = modal;
    const ok = await run(
      async () => {
        const result = await api(mode, Object.fromEntries(form));
        if (result.ceremonyId) {
          const url = new URL(window.location.href);
          url.searchParams.delete("invite");
          url.searchParams.set("award", String(result.ceremonyId));
          history.replaceState({}, "", url);
        }
      },
      data.invitation
        ? "Welcome. You've joined the ceremony."
        : "Welcome to Friendship Awards.",
    );
    if (ok) setModal("");
  }

  /** Opens a friend's invitation while preserving it through account creation.
   * @param event Invitation-link form submission.
   * @returns Resolves after validating and opening the invitation.
   */
  async function submitJoinLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await run(async () => {
      const query = invitationQuery(
        String(form.get("invitation") ?? ""),
        window.location.origin,
      );
      const response = await fetch(`/api/state${query}`, { cache: "no-store" });
      await readApiResponse(response, "This invitation is unavailable.");
      history.replaceState({}, "", `/${query}`);
    });
    if (ok) setModal(data.user ? "" : "signup");
  }

  /** Joins the selected ceremony and replaces its invitation URL with its ceremony URL.
   * @returns Whether the membership was saved.
   */
  async function joinAward(): Promise<boolean> {
    return run(async () => {
      const result = await api("join");
      const url = new URL(window.location.href);
      url.searchParams.delete("invite");
      url.searchParams.set("award", String(result.ceremonyId));
      history.replaceState({}, "", url);
    }, "You're part of the ceremony.");
  }

  /** Submits a category proposal with its accepted formats and visual theme.
   * @param event Category form submission.
   * @returns Resolves after saving.
   */
  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const types = form.getAll("types");
    if (!types.length) {
      setNotice({ text: "Choose at least one format.", error: true });
      return;
    }
    if (
      await run(
        () =>
          api("categories", {
            ...Object.fromEntries(form),
            types,
            theme,
          }),
        "Your category is in. Rally the group.",
      )
    )
      setModal("");
  }

  /** Uploads entry media and submits a nomination.
   * @param event Nomination form submission.
   * @returns Resolves after uploads and persistence complete.
   */
  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const categoryId = String(values.categoryId);
    const category = categories.find((c) => c.id === categoryId);
    if (!category) return;
    const validation = nominationError(
      category.types,
      undefined,
      String(values.text ?? ""),
      files.map((f) => f.type),
    );
    const missing =
      !acceptsText && !String(values.title ?? "").trim()
        ? "Give your nomination a title."
        : !String(values.nominee ?? "").trim()
          ? "Enter the nominee's name."
          : null;
    if (validation || missing) {
      setNotice({ text: validation ?? missing!, error: true });
      return;
    }
    if (
      await run(async () => {
        const assets: Asset[] = [];
        for (const file of files) {
          const form = new FormData();
          form.set("file", file);
          assets.push(await api<Asset>("upload", form));
        }
        await api("entries", {
          ...values,
          assetIds: assets.map((a) => a.id),
        });
      }, "Nomination submitted. A moment, immortalized.")
    ) {
      setModal("");
      setFiles([]);
    }
  }

  /** Selects a ceremony without carrying another ceremony's entries or dialogs.
   * @param id Ceremony identifier.
   * @returns Resolves after the selected ceremony has loaded.
   */
  async function selectAward(id: number) {
    const url = new URL(window.location.href);
    url.searchParams.delete("invite");
    url.searchParams.set("award", String(id));
    history.replaceState({}, "", url);
    setSelected(null);
    setModal("");
    setView("categories");
    setAdminIds([]);
    setFiles([]);
    setMobile(false);
    await run(async () => {});
  }

  /** Creates an award for the signed-in account and makes its creator the admin.
   * @param event Ceremony creation form submission.
   * @returns Resolves after creation and selection complete.
   */
  async function submitAward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (
      await run(async () => {
        const result = await api("ceremonies", {
          ceremonyName: form.get("ceremonyName"),
          starters: form.get("starters") === "on",
        });
        const url = new URL(window.location.href);
        url.searchParams.delete("invite");
        url.searchParams.set("award", String(result.ceremonyId));
        history.replaceState({}, "", url);
        setView("categories");
        setSelected(null);
        setAdminIds([]);
      }, "Your award is ready. You're its admin.")
    )
      setModal("");
  }

  /** Deletes the confirmed category and refreshes the remaining nominations.
   * @returns Resolves after refreshing the award or displaying the server error.
   */
  async function deleteSelectedCategory() {
    if (!activeCategory || !canDeleteCategory) return;
    const categoryId = activeCategory.id;
    if (
      await run(
        () => api("delete-category", { categoryId }),
        "Category deleted.",
      )
    ) {
      setSelected(null);
      setModal("");
    }
  }

  /** Deletes the selected award after confirmation and reloads the award chooser or next award.
   * @returns Resolves after deletion and state refresh.
   */
  async function deleteSelectedAward() {
    const awardId = data.ceremony?.id;
    if (!awardId || !admin) return;
    if (
      await run(async () => {
        await api("admin/delete", { awardId });
        clearAwardSelection();
        setSelected(null);
        setAdminIds([]);
        setFiles([]);
        setMobile(false);
      }, "Award deleted.")
    ) {
      setModal("");
    }
  }

  /** Opens the stage after refreshing the selected award's results.
   * @returns Resolves after data has refreshed.
   */
  async function startPresentation() {
    const awardId = data.ceremony?.id;
    if (awardId && (await run(async () => {}, "")))
      setPresentingAwardId(awardId);
  }

  /** Leaves the presentation and releases its fullscreen stage. */
  const closePresentation = useCallback(() => {
    setPresentingAwardId(null);
  }, []);

  useEffect(() => {
    if (presentingAwardId && presentingAwardId !== data.ceremony?.id)
      closePresentation();
  }, [presentingAwardId, data.ceremony?.id, closePresentation]);

  /** Renders an entry with its media and context-specific actions.
   * @param entry Nomination to display.
   * @param review Whether this is the organizer's review of a nomination.
   * @returns Entry card.
   */
  function entryCard(entry: Entry, review = false) {
    const ballot = data.votes[entry.categoryId] ?? [];
    const voted = !review && ballot.includes(entry.id);
    const category = categories.find((item) => item.id === entry.categoryId);
    const canPick =
      category &&
      (category.voteLimit === 1 || ballot.length < category.voteLimit);
    return (
      <article
        className={`entry-card ${voted ? "is-voted" : ""}`}
        key={entry.id}
      >
        {entry.duplicate && (
          <p className="duplicate-label">
            {t("Duplicate · Excluded from voting")}
          </p>
        )}
        <div className="entry-top">
          <span className="avatar small">
            {entry.nominee.slice(0, 1).toUpperCase()}
          </span>
          <div>
            {entry.title && <h3>{entry.title}</h3>}
            <p>
              {t("Nominee") + " "}
              <strong>{entry.nominee}</strong>
            </p>
          </div>
          {voted && (
            <span className="badge lilac">
              <Check size={13} />
              {" " + t("Your vote")}
            </span>
          )}
        </div>
        {entry.text && <p className="entry-text">{entry.text}</p>}
        {entry.description && (
          <p className="entry-text entry-description">{entry.description}</p>
        )}
        {entry.assets.length > 0 && (
          <div className="entry-media">
            {entry.assets.map((asset) =>
              asset.type.startsWith("image") ? (
                <a
                  key={asset.id}
                  href={`/api/media/${asset.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img
                    src={`/api/media/${asset.id}`}
                    alt={asset.name}
                    loading="lazy"
                  />
                </a>
              ) : (
                <video
                  key={asset.id}
                  src={`/api/media/${asset.id}`}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={asset.name}
                />
              ),
            )}
          </div>
        )}
        <div className="entry-bottom">
          <span>
            {t("Submitted by") + " "}
            {entry.author}
            {entry.userId === data.user?.id && t(" · You")}
          </span>
          {review || entry.duplicate ? null : phase === "voting" &&
            category?.included ? (
            <button
              className={`button small ${voted ? "secondary" : "primary"}`}
              disabled={busy || (!voted && !canPick)}
              onClick={() =>
                run(
                  () => api("vote", { entryId: entry.id, remove: voted }),
                  voted ? "Vote removed." : "Vote saved.",
                )
              }
            >
              {voted ? <X size={15} /> : <Vote size={15} />}{" "}
              {voted ? t("Remove vote") : t("Vote for this entry")}
            </button>
          ) : entry.votes !== undefined ? (
            <strong>
              {entry.votes} {entry.votes === 1 ? t("vote") : t("votes")}
            </strong>
          ) : (
            <span className="private-label">
              <LockKeyhole size={13} />
              {" " + t("Private until voting")}
            </span>
          )}
        </div>
        {review && admin && open && (
          <div className="nomination-controls">
            {deletingId === entry.id ? (
              <>
                <p>
                  {t(
                    "Permanently delete this nomination and any attached file?",
                  )}
                </p>
                <button
                  className="button small secondary"
                  disabled={busy}
                  onClick={() => setDeletingId("")}
                >
                  {t("Keep nomination")}
                </button>
                <button
                  className="button small delete-award-confirm"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => api("admin/delete-entry", { entryId: entry.id }),
                      "Nomination deleted.",
                    )
                  }
                >
                  {t("Confirm deletion")}
                </button>
              </>
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={entry.duplicate}
                    disabled={busy}
                    onChange={(event) => {
                      const duplicate = event.target.checked;
                      run(() =>
                        api("admin/duplicate", {
                          entryId: entry.id,
                          duplicate,
                        }),
                      );
                    }}
                  />
                  {t("Duplicate")}
                </label>
                <button
                  className="button small secondary delete-award-link"
                  disabled={busy}
                  onClick={() => setDeletingId(entry.id)}
                >
                  <Trash2 size={15} /> {t("Delete nomination")}
                </button>
              </>
            )}
          </div>
        )}
      </article>
    );
  }

  if (!loaded) {
    return (
      <main className="loading" role="status">
        <LoaderCircle className="spin" aria-hidden="true" />
        {t("Getting the party ready…")}
      </main>
    );
  }

  if (presentingAwardId && presentingAwardId === data.ceremony?.id) {
    return (
      <CeremonyPresentation
        name={data.ceremony?.name ?? "Friendship Awards"}
        categories={ballotCategories}
        entries={data.entries}
        trophy={<TrophyArt className="presentation-trophy" />}
        onClose={closePresentation}
      />
    );
  }

  return (
    <ModalNoticeContext.Provider value={notice}>
      <div className={workspaceReady ? "app-shell" : "landing-shell"}>
        {!workspaceReady ? (
          <Introduction
            data={data}
            error={loadError}
            busy={busy}
            onLogin={() => launch("login")}
            onSignup={() => launch("signup")}
            onFind={() => launch("join-link")}
            onAwards={() => setModal("awards")}
            onAccount={() => setModal("account")}
            onJoin={joinAward}
          />
        ) : (
          <>
            <aside
              className={`sidebar ${mobile ? "mobile-open" : ""}`}
              id="award-navigation"
              onKeyDown={(event) => {
                if (mobile && event.key === "Escape") closeMobileNavigation();
              }}
            >
              <div className="sidebar-heading">
                <a
                  className="wordmark"
                  href={`/?award=${data.ceremony?.id}`}
                  aria-label={t("Friendship Awards home")}
                  onClick={(event) => {
                    if (
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey ||
                      event.button !== 0
                    )
                      return;
                    event.preventDefault();
                    openAwardView(allowedViews[0]);
                  }}
                >
                  <Sparkles size={25} /> <span>Friendship Awards</span>
                </a>
                <button
                  className="icon-button mobile-nav-close"
                  ref={mobileCloseButton}
                  aria-label={t("Close navigation")}
                  onClick={closeMobileNavigation}
                >
                  <X size={20} />
                </button>
              </div>
              <div className="ceremony-selector">
                <div className="ceremony-icon">
                  <Trophy size={20} />
                </div>
                <div>
                  <strong>{data.ceremony?.name ?? "Friendship Awards"}</strong>
                  {admin && <span>{t("You organize this ceremony")}</span>}
                  <button
                    className="text-button"
                    onClick={() => launch("awards")}
                  >
                    {t("Your awards")}
                  </button>
                </div>
              </div>
              <span className="nav-label">{t("THE CEREMONY")}</span>
              <nav aria-label={t("Main navigation")}>
                {[
                  {
                    id: "categories",
                    icon: LayoutGrid,
                    label: t("Nomination"),
                    count: categories.length,
                  },
                  {
                    id: "entries",
                    icon: ImageIcon,
                    label: t("My submissions"),
                  },
                  { id: "voting", icon: Vote, label: t("Voting") },
                  { id: "ceremony", icon: Trophy, label: t("The Ceremony") },
                ]
                  .filter((item) => allowedViews.includes(item.id))
                  .map(({ id, icon: Icon, label, count }) => (
                    <button
                      key={id}
                      className={`nav-item ${view === id ? "active" : ""}`}
                      onClick={() => openAwardView(id)}
                    >
                      <Icon size={19} strokeWidth={1.7} />
                      <span>{label}</span>
                      {count !== undefined && (
                        <span className="nav-count">{count}</span>
                      )}
                    </button>
                  ))}
              </nav>
              {admin && (
                <>
                  <span className="nav-label admin-label">
                    {t("BEHIND THE SCENES")}
                  </span>
                  <button
                    className={`nav-item ${view === "admin" ? "active" : ""}`}
                    onClick={() => openAwardView("admin")}
                  >
                    <Settings2 size={19} />
                    <span>{t("Settings")}</span>
                  </button>
                </>
              )}
              <div className="sidebar-bottom">
                <button className="nav-item" onClick={() => launch("help")}>
                  <CircleHelp size={19} />
                  <span>{t("How it works")}</span>
                </button>
                {data.user ? (
                  <button
                    className="account-button"
                    onClick={() => launch("account")}
                  >
                    <span className="avatar">
                      {data.user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <strong>{data.user.name}</strong>
                    </span>
                    <ChevronDown size={16} />
                  </button>
                ) : (
                  <button
                    className="button primary full"
                    disabled={!!loadError}
                    onClick={() => launch("login")}
                  >
                    {t("Join Friendship Awards")}
                  </button>
                )}
              </div>
            </aside>
            {mobile && (
              <div
                className="mobile-nav-backdrop"
                aria-hidden="true"
                onClick={closeMobileNavigation}
              />
            )}
            <div className="workspace">
              <header className="topbar">
                <div className="breadcrumbs">
                  <button
                    className="icon-button mobile-menu"
                    aria-label={t("Toggle navigation")}
                    aria-controls="award-navigation"
                    aria-expanded={mobile}
                    ref={mobileMenuButton}
                    onClick={() => setMobile(!mobile)}
                  >
                    <Menu size={21} />
                  </button>
                  <span>Friendship Awards</span>
                  <span className="breadcrumb-slash">/</span>
                  <strong>
                    {t(
                      (
                        {
                          categories: "Nomination",
                          entries: "My submissions",
                          voting: "Voting",
                          ceremony: "The Ceremony",
                          admin: "Settings",
                        } as Record<string, string>
                      )[view] ?? "Nomination",
                    )}
                  </strong>
                </div>
                <div className="topbar-right">
                  <LanguageSelect />
                  {data.user ? (
                    <button
                      className="avatar"
                      aria-label={t("Your account")}
                      onClick={() => setModal("account")}
                    >
                      {data.user.name.slice(0, 1).toUpperCase()}
                    </button>
                  ) : (
                    <button
                      className="text-button"
                      disabled={!!loadError}
                      onClick={() => launch("login")}
                    >
                      {t("Sign in")}
                    </button>
                  )}
                </div>
              </header>
              <main className="main-content">
                {loadError && (
                  <div className="error-panel" role="alert">
                    <strong>{t("We couldn't load the ceremony.")}</strong>
                    <p>{translateError(language, loadError)}</p>
                    <button
                      className="button primary"
                      onClick={() =>
                        refresh().catch((e) => setLoadError(e.message))
                      }
                    >
                      {t("Try again")}
                    </button>
                  </div>
                )}
                {view === "categories" && (
                  <>
                    <section className="nomination-overview">
                      <div>
                        <h1>{t("Nomination")}</h1>
                        <p>
                          {t(
                            "Choose a category and nominate a moment, or add a category for the group.",
                          )}
                        </p>
                      </div>
                      <div className="button-row nomination-actions">
                        <button
                          className="button primary"
                          disabled={!!loadError || !open}
                          onClick={() => launch("entry")}
                        >
                          <Plus size={17} />
                          {" " + t("Nominate a moment")}
                        </button>
                        <button
                          className="button secondary"
                          disabled={!!loadError || !open}
                          onClick={() => {
                            setTheme(0);
                            launch("category");
                          }}
                        >
                          <Plus size={17} />
                          {" " + t("Add a category")}
                        </button>
                      </div>
                    </section>
                    <div className="ceremony-strip">
                      <div className="strip-steps">
                        <span className="current" aria-current="step">
                          <span className="step-dot" />
                          {" " + t("Nomination")}
                        </span>
                        <span className="step-connector" />
                        <span>
                          <Vote size={16} />
                          {" " + t("Voting")}
                        </span>
                        <span className="step-connector" />
                        <span>
                          <Trophy size={16} />
                          {" " + t("The Ceremony")}
                        </span>
                      </div>
                      <div className="strip-meta">
                        <Clock3 size={15} />
                        {" " + t("Voting comes next")}
                      </div>
                    </div>
                  </>
                )}
                {(view === "categories" ||
                  (view === "voting" && phase === "voting")) && (
                  <section className="categories-section">
                    <div className="section-heading">
                      <div>
                        {view === "voting" && (
                          <p className="eyebrow">
                            {t("YOUR VOICE, YOUR WINNERS")}
                          </p>
                        )}
                        <h2>
                          {view === "voting"
                            ? t("{done} of {total} categories complete", {
                                done: completed.size,
                                total: ballotCategories.length,
                              })
                            : t("Categories")}
                        </h2>
                        {view === "voting" && (
                          <p>
                            {t("You can change your votes until the deadline.")}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="category-toolbar">
                      <div
                        className="tabs"
                        role="group"
                        aria-label={t("Category filter")}
                      >
                        {tabs.map((tab) => (
                          <button
                            key={tab.id}
                            className={filter === tab.id ? "selected" : ""}
                            aria-pressed={filter === tab.id}
                            onClick={() => setFilter(tab.id)}
                          >
                            {tab.label}
                            {"count" in tab && <span>{tab.count}</span>}
                          </button>
                        ))}
                      </div>
                      <div className="toolbar-tools">
                        <label className="search">
                          <Search size={16} />
                          <input
                            aria-label={t("Search categories")}
                            placeholder={t("Find a category…")}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                        </label>
                        <div className="select-wrap">
                          <select
                            aria-label={t("Sort categories")}
                            value={sort}
                            onChange={(e) => setSort(e.target.value)}
                          >
                            <option value="newest">{t("Date added")}</option>
                            <option value="popular">{t("Most upvotes")}</option>
                          </select>
                          <ChevronDown size={14} />
                        </div>
                      </div>
                    </div>
                    {visibleCategories.length ? (
                      <div className="category-grid">
                        {visibleCategories.map((category) => (
                          <article className="category-card" key={category.id}>
                            <button
                              className="cover-button"
                              aria-label={t("Explore {category}", {
                                category: category.title,
                              })}
                              onClick={() => launch("detail", category)}
                            >
                              <CategoryArt theme={category.theme} />
                            </button>
                            <div className="category-body">
                              {voting && (
                                <VoteProgress
                                  category={category}
                                  votes={data.votes}
                                />
                              )}
                              <div className="category-summary">
                                <h3>
                                  <button
                                    className="category-title"
                                    onClick={() => launch("detail", category)}
                                  >
                                    {category.title}
                                  </button>
                                </h3>
                                {category.description && (
                                  <p>{category.description}</p>
                                )}
                              </div>
                              <div className="category-formats">
                                {category.types.map((type) => {
                                  const Icon =
                                    FORMAT_ICONS[
                                      type as keyof typeof FORMAT_ICONS
                                    ];
                                  return (
                                    <span key={type}>
                                      <Icon size={13} />
                                      {t(type)}
                                    </span>
                                  );
                                })}
                              </div>
                              <div className="category-bottom">
                                <button
                                  className={`upvote ${category.upvoted ? "upvoted" : ""}`}
                                  aria-label={t(
                                    category.upvoted
                                      ? "Remove upvote from {category}"
                                      : "Upvote {category}",
                                    { category: category.title },
                                  )}
                                  aria-pressed={category.upvoted}
                                  disabled={busy || !open}
                                  onClick={() => {
                                    if (!data.user) launch("login");
                                    else
                                      run(() =>
                                        api("upvote", {
                                          categoryId: category.id,
                                          active: !category.upvoted,
                                        }),
                                      );
                                  }}
                                >
                                  <ChevronUp size={17} />
                                  {category.upvotes}
                                  <span>
                                    {t(
                                      category.upvotes === 1 ? "like" : "likes",
                                    )}
                                  </span>
                                </button>
                                <button
                                  className="card-entry-button"
                                  onClick={() => launch("detail", category)}
                                >
                                  {category.entryCount}{" "}
                                  {category.entryCount === 1
                                    ? t("entry")
                                    : t("entries")}
                                  <span className="tiny-chevron">
                                    <ChevronRight size={14} />
                                  </span>
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : voting && filter === "remaining" && pending === 0 ? (
                      <Empty
                        icon={<CheckCircle2 />}
                        title={t("All votes cast")}
                        description={t(
                          "You can change your votes until the deadline.",
                        )}
                        action={
                          <button
                            className="button primary"
                            onClick={() => {
                              setFilter("all");
                              setSearch("");
                            }}
                          >
                            {t("Review votes")}
                          </button>
                        }
                      />
                    ) : (
                      <Empty
                        icon={<Search />}
                        title={
                          search || voting
                            ? t("No categories found")
                            : t("The stage is yours")
                        }
                        description={
                          search || voting
                            ? t("Try another name or clear your filters.")
                            : t(
                                "Every great ceremony starts with one good idea. Propose the first category.",
                              )
                        }
                        action={
                          open ? (
                            <button
                              className="button primary"
                              onClick={() => launch("category")}
                            >
                              <Plus size={16} />
                              {" " + t("Propose a category")}
                            </button>
                          ) : undefined
                        }
                      />
                    )}
                  </section>
                )}
                {view === "entries" && (
                  <>
                    <PageHeading
                      eyebrow={t("YOUR LITTLE HALL OF FAME")}
                      title={t("The moments you put forward.")}
                      description={t(
                        "Your nominations appear here. Entries marked as duplicates stay off the ballot.",
                      )}
                      action={
                        open ? (
                          <button
                            className="button primary"
                            onClick={() => launch("entry")}
                          >
                            <Plus size={17} />
                            {" " + t("Submit an entry")}
                          </button>
                        ) : undefined
                      }
                    />
                    {data.user &&
                    data.entries.some((e) => e.userId === data.user?.id) ? (
                      <div className="entries-list">
                        {data.entries
                          .filter((e) => e.userId === data.user?.id)
                          .map((entry) => (
                            <div key={entry.id}>
                              <p className="entry-category-label">
                                {
                                  categories.find(
                                    (c) => c.id === entry.categoryId,
                                  )?.title
                                }
                              </p>
                              {entryCard(entry)}
                            </div>
                          ))}
                      </div>
                    ) : (
                      <Empty
                        icon={<ImageIcon />}
                        title={t("Your next “remember when?” starts here.")}
                        description={t(
                          "Nominate an unforgettable photo, a legendary video, or a quote the group will never let go.",
                        )}
                        action={
                          open ? (
                            <button
                              className="button primary"
                              onClick={() => launch("entry")}
                            >
                              {t("Nominate a moment")}
                            </button>
                          ) : undefined
                        }
                      />
                    )}
                  </>
                )}
                {view === "voting" && phase !== "voting" && (
                  <>
                    <PageHeading
                      eyebrow={t("THE PEOPLE HAVE A SAY")}
                      title={
                        phase === "closed"
                          ? t("The votes are in.")
                          : t("Good things are worth the wait.")
                      }
                      description={
                        phase === "closed"
                          ? t(
                              "Voting is now closed. The next stop is the ceremony.",
                            )
                          : t(
                              "Once nominations close, your host will choose the categories and open the voting room.",
                            )
                      }
                    />
                    <Empty
                      icon={phase === "closed" ? <CheckCircle2 /> : <Vote />}
                      title={
                        phase === "closed"
                          ? t("Every vote counts. Yours included.")
                          : t("The voting room is getting ready.")
                      }
                      description={
                        phase === "closed"
                          ? t(
                              "Grab your friends and get ready to celebrate your winners.",
                            )
                          : t(
                              "For now, keep the nominations coming and upvote the categories you want to see.",
                            )
                      }
                      action={
                        <button
                          className="button secondary"
                          onClick={() =>
                            setView(
                              phase === "closed" ? "ceremony" : "categories",
                            )
                          }
                        >
                          {phase === "closed"
                            ? t("Go to the ceremony")
                            : t("Explore categories")}
                        </button>
                      }
                    />
                  </>
                )}
                {view === "ceremony" && (
                  <>
                    <PageHeading
                      eyebrow={t("THE MOMENT YOU'VE BEEN WAITING FOR")}
                      title={t("A little glamour. A lot of lore.")}
                      description={t(
                        "Gather your people. Put it on the big screen. Give the legends their flowers.",
                      )}
                    />
                    {phase === "closed" &&
                    (admin || data.ceremony?.revealed) ? (
                      <div className="ceremony-ready">
                        <TrophyArt />
                        <h2>
                          {t("Your winners are ready for their close-up.")}
                        </h2>
                        <p>
                          {ballotCategories.length}
                          {" " + t("awards.") + " "}
                          {data.stats.votes}{" "}
                          {t("votes. One unforgettable group.")}
                        </p>
                        <button
                          className="button primary"
                          disabled={busy}
                          onClick={startPresentation}
                        >
                          <Play size={17} />
                          {" " + t("Start the presentation")}
                        </button>
                        {admin && !data.ceremony?.revealed && (
                          <div className="publish-results">
                            <p>{t("Only you can see the results so far.")}</p>
                            <button
                              className="text-button"
                              disabled={busy}
                              onClick={() =>
                                run(
                                  () => api("admin/reveal"),
                                  "The winners are now visible to everyone.",
                                )
                              }
                            >
                              {t("Share winners with everyone")}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <Empty
                        icon={<Trophy />}
                        title={
                          phase === "closed"
                            ? t(
                                "Your host is putting on the finishing touches.",
                              )
                            : t("The best is yet to come.")
                        }
                        description={
                          phase === "closed"
                            ? t(
                                "Winners will appear here as soon as the host shares the results.",
                              )
                            : t(
                                "When voting wraps up, this becomes your very own awards stage. Cue the applause.",
                              )
                        }
                      />
                    )}
                  </>
                )}
                {view === "admin" && admin && (
                  <>
                    <PageHeading
                      eyebrow={t("YOU'RE RUNNING THE SHOW")}
                      title={t("A great night starts here.")}
                      description={t(
                        "Choose what makes the ballot, set the deadline, and let the group decide.",
                      )}
                    />
                    <section className="admin-panel invite-settings">
                      <div className="section-heading">
                        <div>
                          <h2>{t("Invite your friends")}</h2>
                          <p>
                            {t(
                              "Share a link so friends can create an account or sign in and join this ceremony.",
                            )}
                          </p>
                        </div>
                        <button
                          className="button secondary"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const result = await api<{ url: string }>(
                                "admin/invites",
                              );
                              setInviteUrl(result.url);
                            }, "Invitation link is ready to share.")
                          }
                        >
                          <Link2 size={16} />
                          {inviteUrl
                            ? t("Create another link")
                            : t("Create invitation link")}
                        </button>
                      </div>
                      {inviteUrl && (
                        <div className="invite-link-controls">
                          <label className="field">
                            {t("Invitation link")}
                            <input
                              readOnly
                              value={inviteUrl}
                              onFocus={(e) => e.currentTarget.select()}
                            />
                          </label>
                          <div className="button-row">
                            <button
                              className="button primary"
                              onClick={() =>
                                run(
                                  () =>
                                    navigator.clipboard.writeText(inviteUrl),
                                  "Invitation link copied.",
                                )
                              }
                            >
                              <Link2 size={16} />
                              {t("Copy invitation link")}
                            </button>
                            <a
                              className="button secondary"
                              href={`mailto:?subject=${encodeURIComponent(t("Join {award}", { award: data.ceremony?.name ?? "Friendship Awards" }))}&body=${encodeURIComponent(t("Join me at {award}! Create an account or sign in using this invitation: {link}", { award: data.ceremony?.name ?? "Friendship Awards", link: inviteUrl }))}`}
                            >
                              {t("Email invitation")}
                            </a>
                          </div>
                        </div>
                      )}
                    </section>
                    <div className="admin-stats">
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => launch("members")}
                      >
                        <Users />
                        <strong>{data.stats.members}</strong>
                        <span>
                          {t("People in the party")} <ChevronRight />
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => launch("review")}
                      >
                        <ImageIcon />
                        <strong>{data.stats.entries}</strong>
                        <span>
                          {t("Review nominations")} <ChevronRight />
                        </span>
                      </button>
                      <div>
                        <Vote />
                        <strong>{data.stats.votes}</strong>
                        <span>{t("Votes cast")}</span>
                      </div>
                    </div>
                    {open ? (
                      <form
                        className="admin-panel"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const form = new FormData(e.currentTarget);
                          if (
                            await run(
                              () =>
                                api("admin/start", {
                                  categoryIds: adminIds,
                                  voteLimits: Object.fromEntries(
                                    adminIds.map((id) => [
                                      id,
                                      Number(form.get(`voteLimit:${id}`)),
                                    ]),
                                  ),
                                  endsAt: new Date(
                                    String(form.get("endsAt")),
                                  ).getTime(),
                                }),
                              "Voting is live. Time to make some tough choices.",
                            )
                          )
                            setView("voting");
                        }}
                      >
                        <h2>{t("Build your ballot")}</h2>
                        <p>
                          {t(
                            "Select categories with entries and set how many picks each person can make in each category. Starting voting closes nominations and locks these limits.",
                          )}
                        </p>
                        <div className="admin-category-list">
                          {categories.map((c) => (
                            <div
                              key={c.id}
                              className={`admin-category ${!c.eligibleCount ? "unavailable" : ""}`}
                            >
                              <label className="admin-category-choice">
                                <input
                                  type="checkbox"
                                  checked={adminIds.includes(c.id)}
                                  disabled={!c.eligibleCount || busy}
                                  onChange={(e) =>
                                    setAdminIds(
                                      e.target.checked
                                        ? [...adminIds, c.id]
                                        : adminIds.filter((id) => id !== c.id),
                                    )
                                  }
                                />
                                <span className={`mini-theme theme-${c.theme}`}>
                                  <Trophy size={18} />
                                </span>
                                <span>
                                  <strong>{c.title}</strong>
                                  <small>
                                    {c.eligibleCount}
                                    {" " + t("eligible for voting ·") + " "}
                                    {c.upvotes}
                                    {" " + t("upvotes")}
                                    {!c.eligibleCount && t(" · Needs an entry")}
                                  </small>
                                </span>
                              </label>
                              {c.eligibleCount > 0 && (
                                <label className="field admin-vote-limit">
                                  {t("Votes per person")}
                                  <input
                                    type="number"
                                    name={`voteLimit:${c.id}`}
                                    aria-label={t(
                                      "Votes per person for {category}",
                                      { category: c.title },
                                    )}
                                    min={1}
                                    max={c.eligibleCount}
                                    step={1}
                                    defaultValue={c.voteLimit}
                                    required
                                    disabled={!adminIds.includes(c.id)}
                                  />
                                </label>
                              )}
                              <button
                                type="button"
                                className="text-button"
                                onClick={() => launch("detail", c)}
                              >
                                {t("Review")}
                              </button>
                            </div>
                          ))}
                        </div>
                        <label className="field">
                          {t("Voting closes at")}
                          <input
                            type="datetime-local"
                            name="endsAt"
                            required
                            min={localDate(now + 120000)}
                            defaultValue={localDate(now + 7 * 86400000)}
                          />
                          <span className="field-hint">
                            {t("Your local time (")}
                            {Intl.DateTimeFormat().resolvedOptions().timeZone}
                            {t("). Voting closes automatically.")}
                          </span>
                        </label>
                        <div className="admin-submit">
                          <span>
                            {adminIds.length}
                            {" " + t("categories selected")}
                          </span>
                          <button
                            className="button primary"
                            disabled={busy || !adminIds.length}
                          >
                            <Vote size={17} />
                            {busy
                              ? t("Opening voting…")
                              : t("Close nominations & start voting")}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="admin-panel">
                        <span className="badge lilac">
                          {phase === "voting"
                            ? t("Voting is live")
                            : t("Voting has closed")}
                        </span>
                        <h2>
                          {phase === "voting"
                            ? t("The group is having its say.")
                            : t("You're ready for the grand finale.")}
                        </h2>
                        <p>
                          {phase === "voting"
                            ? t("Voting ends {date}. {time} remaining.", {
                                date: new Date(
                                  data.ceremony!.endsAt!,
                                ).toLocaleString(language),
                                time: countdown,
                              })
                            : t(
                                "Present the winners privately, or share the results so everyone can enjoy the presentation.",
                              )}
                        </p>
                        {phase === "voting" ? (
                          <button
                            className="button secondary"
                            onClick={() => setModal("close-voting")}
                          >
                            {t("End voting early")}
                          </button>
                        ) : (
                          <div className="button-row">
                            <button
                              className="button primary"
                              disabled={busy}
                              onClick={startPresentation}
                            >
                              <Play size={16} />
                              {" " + t("Present winners")}
                            </button>
                            {!data.ceremony?.revealed && (
                              <button
                                className="button secondary"
                                onClick={() =>
                                  run(
                                    () => api("admin/reveal"),
                                    "Winners are now visible to everyone.",
                                  )
                                }
                              >
                                {t("Share results with everyone")}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="admin-delete-actions">
                      <button
                        className="button secondary delete-award-link"
                        disabled={busy}
                        onClick={() => launch("delete-award")}
                      >
                        <Trash2 size={16} /> {t("Delete award")}
                      </button>
                    </div>
                  </>
                )}
                <footer className="page-footer">
                  <span>
                    FRIENDSHIP AWARDS <Sparkles size={13} />
                  </span>
                </footer>
              </main>
            </div>
          </>
        )}
        {notice && !modal && (
          <div
            className={`toast ${notice.error ? "error" : ""}`}
            role={notice.error ? "alert" : "status"}
          >
            {notice.error ? (
              <CircleHelp size={19} />
            ) : (
              <CheckCircle2 size={19} />
            )}
            <span>
              {notice.error
                ? translateError(language, notice.text)
                : t(notice.text)}
            </span>
            <button
              className="icon-button"
              aria-label={t("Dismiss notification")}
              onClick={() => setNotice(null)}
            >
              <X size={17} />
            </button>
          </div>
        )}
        {modal === "review" && admin && (
          <Modal
            title={t("Review nominations")}
            wide
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {open
                ? t(
                    "Duplicates stay in My submissions and are excluded from voting.",
                  )
                : t("Voting has started. Nominations are now read-only.")}
            </p>
            {!data.stats.entries && (
              <p className="info-note">{t("No entries to show.")}</p>
            )}
            {categories.map((category) => {
              const entries = reviewEntries.get(category.id);
              if (!entries) return null;
              return (
                <section key={category.id} className="detail-entries">
                  <h3>
                    {category.title} ({entries.length})
                  </h3>
                  {entries.map((entry) => entryCard(entry, true))}
                </section>
              );
            })}
          </Modal>
        )}
        {modal === "members" && admin && data.members && (
          <Modal title={t("People in the party")} close={() => setModal("")}>
            <p className="modal-description">{data.ceremony?.name}</p>
            <ul className="party-members">
              {data.members.map((member) => (
                <li key={member.id}>
                  <span className="avatar" aria-hidden="true">
                    {Array.from(member.name)[0]?.toUpperCase()}
                  </span>
                  <strong>{member.name}</strong>
                  {member.id === data.user?.id && <span>{t("Organizer")}</span>}
                </li>
              ))}
            </ul>
          </Modal>
        )}
        {modal === "create-award" && data.user && (
          <Modal
            title={t("Create your Friendship Awards.")}
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {t(
                "A new group, a new occasion, or another year of memories. You'll be the admin of this ceremony.",
              )}
            </p>
            <form className="stack-form" onSubmit={submitAward}>
              <label className="field">
                {t("Ceremony name")}
                <input
                  name="ceremonyName"
                  defaultValue="Friendship Awards"
                  required
                  maxLength={80}
                />
              </label>
              <label className="checkbox-label">
                <input type="checkbox" name="starters" defaultChecked />
                <span>{t("Start with six suggested categories")}</span>
              </label>
              <button className="button primary full" disabled={busy}>
                <Plus size={17} />
                {busy ? t("Creating…") : t("Create award")}
              </button>
            </form>
          </Modal>
        )}
        {modal === "awards" && data.user && (
          <Modal title={t("Your awards")} close={() => setModal("")}>
            <AwardList ceremonies={data.ceremonies} select={selectAward} />
            <div className="button-row award-actions">
              <button
                className="button primary"
                onClick={() => launch("join-link")}
              >
                <Users size={16} />
                {t("Join an Award")}
              </button>
              <button
                className="button secondary"
                onClick={() => launch("create-award")}
              >
                <Plus size={16} />
                {t("Create an Award")}
              </button>
            </div>
          </Modal>
        )}
        {modal === "join-link" && (
          <Modal
            title={t("Join your friends.")}
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {t("Paste the invitation link your friend shared with you.")}
            </p>
            <form className="stack-form" onSubmit={submitJoinLink}>
              <label className="field">
                {t("Invitation link")}
                <input
                  name="invitation"
                  type="text"
                  placeholder={t("Paste your Friendship Awards invitation")}
                  required
                  autoComplete="off"
                />
              </label>
              <button className="button primary full" disabled={busy}>
                <Users size={17} />
                {busy
                  ? t("Opening invitation…")
                  : t("Continue to the ceremony")}
              </button>
            </form>
          </Modal>
        )}
        {["login", "signup"].includes(modal) && (
          <Modal
            title={
              modal === "signup"
                ? data.invitation
                  ? t("Join {award}", { award: data.invitation.name })
                  : t("Create your account.")
                : t("Welcome back.")
            }
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {data.invitation
                ? modal === "signup"
                  ? t(
                      "Create an account to accept your invitation and join your friends.",
                    )
                  : t(
                      "Sign in to accept your invitation and join the ceremony.",
                    )
                : t(
                    "Sign in or create an account to join your friends' ceremonies.",
                  )}
            </p>
            <form className="stack-form" onSubmit={submitAuth}>
              {modal === "signup" && (
                <label className="field">
                  {t("Your name")}
                  <input
                    name="name"
                    required
                    maxLength={80}
                    autoComplete="name"
                    placeholder={t("What does the group call you?")}
                  />
                </label>
              )}
              <label className="field">
                {t("Email address")}
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder={t("you@example.com")}
                />
              </label>
              <label className="field">
                {t("Password")}
                <input
                  name="password"
                  type="password"
                  required
                  minLength={modal === "signup" ? 10 : 1}
                  maxLength={128}
                  autoComplete={
                    modal === "signup" ? "new-password" : "current-password"
                  }
                  placeholder={
                    modal === "signup"
                      ? t("At least 10 characters")
                      : t("Your password")
                  }
                />
              </label>
              <button className="button primary full" disabled={busy}>
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={17} />
                    {t("One moment…")}
                  </>
                ) : modal === "signup" ? (
                  data.invitation ? (
                    t("Create account & join ceremony")
                  ) : (
                    t("Create my account")
                  )
                ) : data.invitation ? (
                  t("Sign in & join ceremony")
                ) : (
                  t("Sign in")
                )}
              </button>
            </form>
            <div className="or-divider">
              <span>{t("or keep it simple")}</span>
            </div>
            <div className="provider-buttons">
              {(["google", "apple"] as const).map((provider) => (
                <a
                  className={`button secondary provider ${!data.providers[provider] ? "provider-disabled" : ""}`}
                  href={
                    data.providers[provider]
                      ? `/auth/${provider}${selectionQuery(window.location.search)}`
                      : undefined
                  }
                  aria-disabled={!data.providers[provider]}
                  target="_top"
                  key={provider}
                >
                  <ProviderMark provider={provider} />
                  {t("Continue with") + " "}
                  {provider === "google" ? t("Google") : t("Apple")}
                  {!data.providers[provider] && (
                    <small>{t("Not connected yet")}</small>
                  )}
                </a>
              ))}
            </div>
            <p className="auth-switch">
              {modal === "login"
                ? t("New here?")
                : t("Already have an account?")}{" "}
              <button
                onClick={() => setModal(modal === "login" ? "signup" : "login")}
              >
                {modal === "login" ? t("Create an account") : t("Sign in")}
              </button>
            </p>
          </Modal>
        )}
        {modal === "category" && (
          <Modal
            title={t("Every legend starts somewhere.")}
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {t("Pitch an award the whole group will get behind.")}
            </p>
            <form className="stack-form" onSubmit={submitCategory}>
              <label className="field">
                {t("Category name")}
                <input
                  name="title"
                  placeholder={t("e.g. Most Likely to Miss the Train")}
                  required
                  maxLength={70}
                />
              </label>
              <label className="field">
                {t("Description (optional)")}
                <textarea
                  name="description"
                  placeholder={t("Set the scene. What are we celebrating?")}
                  maxLength={250}
                  rows={3}
                />
              </label>
              <fieldset className="format-field">
                <legend>{t("Allowed formats")}</legend>
                <div className="format-options">
                  {NOMINATION_KINDS.map((type) => {
                    const Icon = FORMAT_ICONS[type];
                    return (
                      <label key={type}>
                        <input
                          type="checkbox"
                          name="types"
                          value={type}
                          defaultChecked={type === "text"}
                          onChange={() => setNotice(null)}
                        />
                        <Icon size={19} />
                        <span>{t(type)}</span>
                        <Check className="format-check" size={14} />
                      </label>
                    );
                  })}
                </div>
                <p className="field-hint">
                  {t(
                    "Select one or more formats. Choose Text to allow nominations without a file.",
                  )}
                </p>
              </fieldset>
              <fieldset className="format-field">
                <legend>{t("Give it a color")}</legend>
                <div className="theme-options">
                  {THEME_LABELS.map((label, i) => (
                    <button
                      type="button"
                      key={label}
                      className={`theme-swatch theme-${i} ${theme === i ? "chosen" : ""}`}
                      aria-label={t(label)}
                      aria-pressed={theme === i}
                      onClick={() => setTheme(i)}
                    >
                      {theme === i && <Check size={18} />}
                    </button>
                  ))}
                </div>
              </fieldset>
              <button className="button primary full" disabled={busy}>
                <Plus size={17} />
                {busy ? t("Creating…") : t("Put it on the lineup")}
              </button>
            </form>
          </Modal>
        )}
        {modal === "entry" && (
          <Modal
            title={t("This one deserves an award.")}
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {t(
                "A legendary quote, an iconic photo, or a moment caught on video. Make it count.",
              )}
            </p>
            <form className="stack-form" onSubmit={submitEntry} noValidate>
              <label className="field">
                {t("The award category")}
                <div className="select-wrap form-select">
                  <select
                    name="categoryId"
                    required
                    value={activeCategory?.id ?? ""}
                    onChange={(e) => {
                      const category =
                        categories.find((c) => c.id === e.target.value) ?? null;
                      setSelected(category);
                      setFiles([]);
                      setNotice(null);
                    }}
                  >
                    <option value="" disabled>
                      {t("Choose the perfect category")}
                    </option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} />
                </div>
                {activeCategory && (
                  <span className="field-hint">
                    {t("Allowed formats") + " · "}
                    {formats.map((type) => t(type)).join(", ")}
                  </span>
                )}
              </label>
              <label className="field">
                {t("Who's the nominee?")}
                <input
                  name="nominee"
                  required
                  maxLength={100}
                  placeholder={t("A person, a group, or the moment itself")}
                />
              </label>
              {activeCategory && (
                <label className="field">
                  {acceptsText ? (
                    <>
                      {accept
                        ? t("Title/Nomination Text")
                        : t("Nomination text (required)")}
                      <textarea
                        name="text"
                        required
                        maxLength={5000}
                        rows={3}
                        placeholder={t("Write your nomination here.")}
                      />
                    </>
                  ) : (
                    <>
                      {t("Give the moment a title")}
                      <input
                        name="title"
                        required
                        maxLength={120}
                        placeholder={t("e.g. The speech nobody asked for")}
                      />
                    </>
                  )}
                </label>
              )}
              <label className="field">
                {t("Description (optional)")}
                <textarea
                  name="description"
                  maxLength={5000}
                  rows={2}
                  placeholder={t("Add a little context.")}
                />
              </label>
              {activeCategory && accept && (
                <>
                  <label className="upload-zone">
                    <Upload size={25} />
                    <strong>{uploadLabel}</strong>
                    <span>
                      {acceptsText ? t("Optional") : t("Required")}
                      {" · " + t("25 MB maximum")}
                    </span>
                    <input
                      type="file"
                      aria-label={uploadLabel}
                      accept={accept}
                      onChange={(e) => {
                        const incoming = Array.from(e.target.files ?? []);
                        if (!incoming.length) return;
                        if (
                          incoming.length !== 1 ||
                          incoming[0].size > MAX_FILE_BYTES
                        ) {
                          setNotice({
                            text: "Choose exactly one file, 25 MB or smaller.",
                            error: true,
                          });
                          e.target.value = "";
                          return;
                        }
                        const validation = attachmentError(
                          formats,
                          incoming.map((f) => f.type),
                        );
                        if (validation) {
                          setNotice({ text: validation, error: true });
                          e.target.value = "";
                          return;
                        }
                        setFiles(incoming);
                        setNotice(null);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {files.map((file) => (
                    <div className="file-row" key={file.name}>
                      {nominationKind(file.type) === "image" ? (
                        <ImageIcon size={17} />
                      ) : (
                        <Film size={17} />
                      )}
                      <span>
                        {file.name}
                        <small>
                          {(file.size / 1024 / 1024).toFixed(1)}
                          {" " + t("MB")}
                        </small>
                      </span>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={t("Remove {filename}", {
                          filename: file.name,
                        })}
                        onClick={() => {
                          setFiles([]);
                          setNotice(null);
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </>
              )}
              <p className="privacy-note">
                <LockKeyhole size={14} />
                {" " +
                  t(
                    "Your entry stays private until voting opens. The host can review it.",
                  )}
              </p>
              <button
                className="button primary full"
                disabled={busy || !activeCategory}
              >
                {busy ? (
                  <>
                    <LoaderCircle size={17} className="spin" />
                    {" " + t("Uploading & submitting…")}
                  </>
                ) : (
                  <>
                    <Plus size={17} />
                    {" " + t("Nominate this moment")}
                  </>
                )}
              </button>
            </form>
          </Modal>
        )}
        {modal === "detail" && activeCategory && (
          <Modal
            title={activeCategory.title}
            wide
            close={() => !busy && setModal("")}
          >
            <div className="detail-cover">
              <CategoryArt theme={activeCategory.theme} />
            </div>
            {activeCategory.description && (
              <p className="modal-description">{activeCategory.description}</p>
            )}
            <div className="detail-info">
              <span>{categoryCounts}</span>
              {open && (
                <div className="button-row">
                  {canDeleteCategory && (
                    <button
                      className="button secondary small delete-award-link"
                      disabled={busy}
                      onClick={() => launch("delete-category", activeCategory)}
                    >
                      <Trash2 size={15} /> {t("Delete category")}
                    </button>
                  )}
                  <button
                    className="button primary small"
                    disabled={busy}
                    onClick={() => launch("entry", activeCategory)}
                  >
                    <Plus size={15} />
                    {" " + t("Submit an entry")}
                  </button>
                </div>
              )}
            </div>
            {phase === "voting" && activeCategory.included === 1 && (
              <div role="status">
                <VoteProgress category={activeCategory} votes={data.votes} />
              </div>
            )}
            {open && (
              <p className="info-note">
                <LockKeyhole size={15} />
                {admin
                  ? t(
                      "Duplicates stay in My submissions and are excluded from voting.",
                    )
                  : t("Only your own entries appear until voting opens.")}
              </p>
            )}
            {!open && !activeCategory.included && (
              <p className="info-note">
                {t("This category wasn't selected for the final ballot.")}
              </p>
            )}
            {visibleEntries.length ? (
              <div className="detail-entries">
                {visibleEntries.map((entry) => entryCard(entry, admin && open))}
              </div>
            ) : open && activeCategory.entryCount > 0 ? null : (
              <Empty
                icon={<ImageIcon />}
                title={
                  open
                    ? t("No moments here just yet.")
                    : t("No entries to show.")
                }
                description={
                  open
                    ? t(
                        "Be the first to put a legend on the lineup. Other people's nominations appear when voting starts.",
                      )
                    : t("This category has no entries available to you.")
                }
              />
            )}
          </Modal>
        )}
        {modal === "account" && data.user && (
          <Modal
            title={t("Your place at Friendship Awards.")}
            close={() => setModal("")}
          >
            <div className="account-profile">
              <span className="avatar large">
                {data.user.name[0].toUpperCase()}
              </span>
              <div>
                <h3>{data.user.name}</h3>
                <p>{data.user.email}</p>
              </div>
            </div>
            <h3 className="account-subheading">{t("Linked accounts")}</h3>
            <p className="modal-description">
              {t(
                "Use another sign-in method with the same profile, nominations, and votes.",
              )}
            </p>
            {(["google", "apple"] as const).map((provider) => (
              <div className="linked-row" key={provider}>
                <strong>
                  {provider === "google" ? t("Google") : t("Apple")}
                </strong>
                {data.linked.includes(provider) ? (
                  <span className="linked">
                    <CheckCircle2 size={15} />
                    {" " + t("Connected")}
                  </span>
                ) : data.providers[provider] ? (
                  <a
                    className="button secondary small"
                    href={`/auth/${provider}?link=1${data.ceremony ? `&award=${data.ceremony.id}` : ""}`}
                    target="_top"
                  >
                    <Link2 size={14} />
                    {" " + t("Link account")}
                  </a>
                ) : (
                  <span className="muted">
                    {t("Host hasn't connected this yet")}
                  </span>
                )}
              </div>
            ))}
            <button
              className="button secondary full logout"
              disabled={busy}
              onClick={async () => {
                if (
                  await run(
                    async () => {
                      await api("logout");
                      clearAwardSelection();
                    },
                    "You're signed out. See you at Friendship Awards.",
                  )
                ) {
                  setModal("");
                  setView("categories");
                }
              }}
            >
              <LogOut size={16} />
              {" " + t("Sign out")}
            </button>
          </Modal>
        )}
        {modal === "help" && (
          <Modal title={t("A ceremony, your way.")} close={() => setModal("")}>
            <div className="help-steps">
              <div>
                <LayoutGrid />
                <h3>{t("Dream up the awards")}</h3>
                <p>
                  {t(
                    "Propose categories and upvote the ones you love. The host chooses the final lineup.",
                  )}
                </p>
              </div>
              <div>
                <ImageIcon />
                <h3>{t("Nominate your legends")}</h3>
                <p>
                  {t(
                    "Submit text, photos, or videos in the formats a category accepts.",
                  )}
                </p>
              </div>
              <div>
                <Vote />
                <h3>{t("Give credit where it's due")}</h3>
                <p>
                  {t(
                    "The host opens timed voting. Explore all entries in the selected categories and make as many picks as each category allows. Change your picks until the deadline.",
                  )}
                </p>
              </div>
              <div>
                <Trophy />
                <h3>{t("Roll out the red carpet")}</h3>
                <p>
                  {t(
                    "After voting closes, the host presents the winners on the big screen. Ties share the award. Results stay private until the host shares them.",
                  )}
                </p>
              </div>
            </div>
          </Modal>
        )}
        {modal === "close-voting" && (
          <Modal
            title={t("Ready to close the ballot?")}
            close={() => !busy && setModal("")}
          >
            <p className="modal-description">
              {t(
                "This ends voting immediately for everyone. The saved ballots become final, and you can start the winner presentation.",
              )}
            </p>
            <div className="button-row">
              <button className="button secondary" onClick={() => setModal("")}>
                {t("Keep voting open")}
              </button>
              <button
                className="button primary"
                disabled={busy}
                onClick={async () => {
                  if (
                    await run(
                      () => api("admin/close"),
                      "Voting is closed. The stage is yours.",
                    )
                  )
                    setModal("");
                }}
              >
                {t("End voting now")}
              </button>
            </div>
          </Modal>
        )}
        {modal === "delete-category" && activeCategory && canDeleteCategory && (
          <DeleteDialog
            title={t("Delete {category}?", { category: activeCategory.title })}
            description={
              <>
                <strong>{categoryCounts}</strong>
                <br />
                {t(
                  "This permanently deletes the category and all its likes, nominations and attached files, including those submitted by others.",
                )}
              </>
            }
            keep={t("Keep category")}
            confirm={t("Delete category")}
            busy={busy}
            cancel={() => setModal("detail")}
            onConfirm={deleteSelectedCategory}
          />
        )}
        {modal === "delete-award" && admin && data.ceremony && (
          <DeleteDialog
            title={t("Delete {award}?", { award: data.ceremony.name })}
            description={t(
              "This permanently deletes the award, its nominations, votes, and invitations.",
            )}
            keep={t("Keep award")}
            confirm={t("Delete award")}
            busy={busy}
            cancel={() => setModal("")}
            onConfirm={deleteSelectedAward}
          />
        )}
      </div>
    </ModalNoticeContext.Provider>
  );
}

/** Confirms permanent category or award removal before sending the request.
 * @param props Localized labels, pending state and handlers for both choices.
 * @returns A confirmation dialog with a safe cancel action.
 */
function DeleteDialog(props: {
  title: string;
  description: ReactNode;
  keep: string;
  confirm: string;
  busy: boolean;
  cancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useLanguage();
  return (
    <Modal title={props.title} close={() => !props.busy && props.cancel()}>
      <p className="modal-description">{props.description}</p>
      <div className="button-row">
        <button
          className="button secondary"
          disabled={props.busy}
          onClick={props.cancel}
        >
          {props.keep}
        </button>
        <button
          className="button delete-award-confirm"
          disabled={props.busy}
          onClick={props.onConfirm}
        >
          {props.busy ? t("Deleting…") : props.confirm}
        </button>
      </div>
    </Modal>
  );
}

/** Clears the current selection from the URL before restoring an account's default award. */
function clearAwardSelection() {
  const url = new URL(window.location.href);
  url.searchParams.delete("award");
  url.searchParams.delete("invite");
  history.replaceState({}, "", url);
}

/** Formats a timestamp for a browser-local datetime input.
 * @param timestamp Milliseconds since epoch.
 * @returns Local date and time without a zone suffix.
 */
function localDate(timestamp: number): string {
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

/** Displays a consistent page introduction.
 * @param eyebrow Short section label.
 * @param title Page headline.
 * @param description Supporting text.
 * @param action Optional primary action.
 * @returns Page heading block.
 */
function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

/** Shows an intentional empty or upcoming state.
 * @param icon Contextual illustration.
 * @param title State headline.
 * @param description Helpful explanation.
 * @param action Optional next action.
 * @returns Empty-state content.
 */
function Empty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        {icon}
        <Sparkles className="empty-spark" size={18} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}

/** Presents joining as the primary flow, with account creation for invited guests.
 * @param data Current account, invitation preview, and joined ceremonies.
 * @param error Visible loading error.
 * @param busy Whether an action is in progress.
 * @param onLogin Opens sign-in while retaining the invitation.
 * @param onSignup Opens registration while retaining the invitation.
 * @param onFind Opens the invitation-link form.
 * @param onAwards Opens the award chooser for a signed-in account.
 * @param onAccount Opens the account dialog.
 * @param onJoin Accepts the selected invitation.
 * @returns Public introduction or signed-in ceremony hub.
 */
function Introduction({
  data,
  error,
  busy,
  onLogin,
  onSignup,
  onFind,
  onAwards,
  onAccount,
  onJoin,
}: {
  data: AppState;
  error: string;
  busy: boolean;
  onLogin: () => void;
  onSignup: () => void;
  onFind: () => void;
  onAwards: () => void;
  onAccount: () => void;
  onJoin: () => Promise<boolean>;
}) {
  const { language, t } = useLanguage();
  const invitedName =
    data.invitation?.name ??
    (data.user && !data.joined ? data.ceremony?.name : null);
  return (
    <div className="introduction">
      <header className="intro-header">
        <a
          className="wordmark"
          href="/"
          aria-label={t("Friendship Awards home")}
        >
          <Sparkles size={25} />
          <span>Friendship Awards</span>
        </a>
        <div className="button-row intro-header-actions">
          <LanguageSelect />
          {data.user ? (
            <>
              <button className="text-button" onClick={onAwards}>
                {t("Your awards")}
              </button>
              <button className="account-intro" onClick={onAccount}>
                <span className="avatar">
                  {data.user.name[0].toUpperCase()}
                </span>
                {data.user.name}
              </button>
            </>
          ) : (
            <button className="text-button" onClick={onLogin}>
              {t("Sign in")}
            </button>
          )}
        </div>
      </header>
      <main className="intro-main">
        {error && (
          <div className="error-panel" role="alert">
            <strong>{t("We couldn't open this invitation.")}</strong>
            <p>{translateError(language, error)}</p>
            <button className="button secondary" onClick={onFind}>
              {t("Try another invitation")}
            </button>
          </div>
        )}
        {invitedName ? (
          <section className="invite-panel">
            <span className="badge lilac">
              <Users size={14} />
              {t("You're invited")}
            </span>
            <h1>{invitedName}</h1>
            <p>
              {data.user
                ? t(
                    "Join your friends to nominate memorable moments, vote for your favorites, and celebrate the winners.",
                  )
                : t(
                    "Your friends have a ceremony waiting for you. Create an account to accept the invitation and join them.",
                  )}
            </p>
            {data.user ? (
              <button
                className="button primary"
                onClick={onJoin}
                disabled={busy}
              >
                {busy ? t("Joining…") : t("Join this ceremony")}
              </button>
            ) : (
              <>
                <button
                  className="button primary"
                  onClick={onSignup}
                >
                  {t("Create account & join ceremony")}
                </button>
                <p className="invite-signin">
                  {t("Already have an account?")}{" "}
                  <button className="text-button" onClick={onLogin}>
                    {t("Sign in to join")}
                  </button>
                </p>
              </>
            )}
          </section>
        ) : data.user ? (
          <section className="account-hub">
            <p className="eyebrow">{t("YOUR PEOPLE. YOUR MOMENTS.")}</p>
            <h1>{t("Your Friendship Awards")}</h1>
            <p>
              {t(
                "Pick up where you left off, or use a friend's invitation to join another ceremony.",
              )}
            </p>
            <div className="button-row">
              <button className="button primary" onClick={onFind}>
                <Users size={17} />
                {" " + t("Join an Award")}
              </button>
              <button className="button secondary" onClick={onAwards}>
                {t("Your awards")}
              </button>
            </div>
          </section>
        ) : (
          <section className="intro-hero">
            <div className="intro-copy">
              <p className="eyebrow">
                {t("THE MOMENTS YOUR FRIENDS WILL NEVER FORGET.")}
              </p>
              <h1>
                {t("You've got friends.")}
                <br />
                {t("They've got") + " "}
                <em>{t("stories.")}</em>
              </h1>
              <p>
                {t(
                  "The legendary quotes. The unforgettable photos. Join your friends, nominate their finest moments, and help decide who deserves an award.",
                )}
              </p>
              <div className="button-row">
                <button className="button primary" onClick={onFind}>
                  <Users size={17} />
                  {t("Join an Award")}
                </button>
                <button className="button secondary" onClick={onLogin}>
                  {t("Sign in")}
                </button>
              </div>
              <span className="intro-note">
                {t("Have an invitation link? That's your way in.")}
              </span>
            </div>
            <div className="intro-art">
              <TrophyArt />
              <span className="intro-art-label">
                {t("A LITTLE RECOGNITION. A LOT OF FRIENDSHIP.")}
              </span>
            </div>
          </section>
        )}
        {!data.user && !invitedName && (
          <section
            className="intro-steps"
            aria-label={t("How Friendship Awards works")}
          >
            {[
              {
                icon: ImageIcon,
                title: t("Nomination"),
                text: t(
                  "Join the lineup and nominate an unforgettable quote, image, or video in its category.",
                ),
              },
              {
                icon: Vote,
                title: t("Voting"),
                text: t(
                  "Have your say. Pick a favorite in each category before the voting deadline.",
                ),
              },
              {
                icon: Trophy,
                title: t("The Ceremony"),
                text: t(
                  "Get your friends together and celebrate the winners on the big screen.",
                ),
              },
            ].map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <span className="intro-step-icon">
                  <Icon size={25} />
                </span>
                <h2>{title}</h2>
                <p>{text}</p>
              </article>
            ))}
          </section>
        )}
      </main>
      <footer className="intro-footer">
        <span>FRIENDSHIP AWARDS</span>
      </footer>
    </div>
  );
}

/** Lists only ceremonies owned or joined by the account.
 * @param ceremonies Available ceremonies and whether the account can manage each one.
 * @param select Selection callback.
 * @returns Ceremony selection cards.
 */
function AwardList({
  ceremonies,
  select,
}: {
  ceremonies: AppState["ceremonies"];
  select: (id: number) => Promise<void>;
}) {
  const { t } = useLanguage();
  return (
    <div className="award-list">
      {ceremonies.map((ceremony) => (
        <button
          className="award-list-item"
          key={ceremony.id}
          onClick={() => select(ceremony.id)}
        >
          <span className="ceremony-icon">
            <Trophy size={22} />
          </span>
          <span>
            <strong>{ceremony.name}</strong>
            <small>
              {ceremony.canManage ? t("Organizer") : t("Participant")} ·{" "}
              {ceremony.phase === "nominations"
                ? t("Nomination")
                : ceremony.phase === "voting"
                  ? t("Voting")
                  : t("The Ceremony")}
            </small>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
    </div>
  );
}
