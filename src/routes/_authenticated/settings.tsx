import { Suspense, lazy, useEffect, useRef, useState, type FormEvent } from "react";
import { getRouteApi, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, usePrefs } from "@/lib/app";
import { signOut } from "@/lib/auth";
import { getAvatarUrl, updateProfile, uploadAvatar, updateSettings } from "@/services/account";

import { accountOptions } from "@/services/queries";
import { LoadingRecords, RecordsError, MissingRecords } from "@/components/data/QueryStates";
import { Switch } from "@/components/ui/switch";

const SimpleSettingsPage = lazy(() =>
  import("@/components/simple/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);

type SettingsSearch = { classic?: string | undefined };

export const Route = createFileRoute("/_authenticated/settings")({
  validateSearch: (s: Record<string, unknown>): SettingsSearch => ({
    classic: typeof s["classic"] === "string" ? s["classic"] : undefined,
  }),
  loader: async ({ context, location }) => {
    if (new URLSearchParams(location.searchStr).get("classic") === "1") {
      await context.queryClient.ensureQueryData(accountOptions(context.user.id));
    }
  },
  pendingComponent: LoadingRecords,
  errorComponent: RecordsError,
  notFoundComponent: MissingRecords,
  head: () => ({
    meta: [
      { title: "Settings — Daily Hour" },
      { name: "description", content: "Your Daily Hour profile, preferences and account." },
      { property: "og:title", content: "Settings — Daily Hour" },
      { property: "og:description", content: "Your Daily Hour profile, preferences and account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsRouteEntry,
});

function SettingsRouteEntry() {
  const { classic } = Route.useSearch();
  if (classic === "1") return <SettingsPage />;
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <SimpleSettingsPage />
    </Suspense>
  );
}

function SettingsPage() {
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  const { prefs, set } = usePrefs();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: account } = useSuspenseQuery(accountOptions(user?.id ?? ""));
  const [name, setName] = useState(account.profile.display_name ?? "");
  const [settings, setSettings] = useState(account.settings);
  const preferences = useMutation({
    mutationFn: async () => {
      if (!user) return;
      const {
        theme,
        daily_cycles,
        listening_duration,
        reading_duration,
        words_duration,
        speaking_duration,
        writing_duration,
        notifications_enabled,
        preferred_language,
      } = settings;
      return updateSettings(user.id, {
        theme,
        daily_cycles,
        listening_duration,
        reading_duration,
        words_duration,
        speaking_duration,
        writing_duration,
        notifications_enabled,
        preferred_language,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success("Preferences saved");
    },
    onError: () => toast.error("Preferences weren’t saved. Please try again."),
  });
  const [avatar, setAvatar] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    getAvatarUrl(account.profile.avatar_url).then((url) => {
      if (active) setAvatar(url);
    });
    return () => {
      active = false;
    };
  }, [account.profile.avatar_url]);
  useEffect(() => {
    setSettings(account.settings);
  }, [account.settings]);

  if (!user) return null;

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Please enter a display name.");
      return;
    }
    if (trimmed.length > 60) {
      toast.error("Keep your name under 60 characters.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile(user.id, { display_name: trimmed });
      set({ name: trimmed });
      queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success("Name saved");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const p = await uploadAvatar(user.id, file);
      setAvatar(await getAvatarUrl(p.avatar_url));
      toast.success("Photo updated");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const initial = (name || user.email || "?").charAt(0).toUpperCase();

  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="Account" title="Settings" />

      <section className="surface-card p-5 sm:p-6" aria-labelledby="profile-h">
        <h2 id="profile-h" className="text-lg font-semibold">
          Profile
        </h2>
        <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-elevated text-xl font-semibold">
            {avatar ? (
              <img src={avatar} alt="Your profile photo" className="size-full object-cover" />
            ) : (
              <span aria-hidden="true">{initial}</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              id="avatar"
              onChange={(e) => pickAvatar(e.target.files?.[0])}
            />
            <Button
              variant="unstyled"
              size="content"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="btn btn-outline mt-2 min-h-11 px-4 text-sm"
            >
              {uploading ? "Uploading…" : "Change photo"}
            </Button>
          </div>
        </div>
        <form
          onSubmit={saveName}
          className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <label htmlFor="display-name" className="text-sm font-semibold">
              Display name
            </label>
            <input
              id="display-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              autoComplete="nickname"
              className="field min-h-12 w-full"
            />
          </div>
          <Button
            type="submit"
            variant="unstyled"
            size="content"
            disabled={saving}
            className="btn btn-primary min-h-12 px-5"
          >
            {saving ? "Saving…" : "Save name"}
          </Button>
        </form>
      </section>

      <section className="surface-card mt-6 p-5 sm:p-6" aria-labelledby="prefs-h">
        <h2 id="prefs-h" className="text-lg font-semibold">
          Preferences
        </h2>
        <div className="mt-4 divide-y">
          <div className="flex min-h-14 items-center justify-between gap-4">
            <span className="text-sm font-semibold">Theme</span>
            <div className="flex gap-2" role="group" aria-label="Theme">
              {[
                { v: false, l: "Light" },
                { v: true, l: "Dark" },
              ].map((o) => (
                <Button
                  key={o.l}
                  variant="unstyled"
                  size="content"
                  aria-pressed={(settings.theme === "dark") === o.v}
                  onClick={() => setSettings((cur) => ({ ...cur, theme: o.v ? "dark" : "light" }))}
                  className={`btn min-h-11 px-4 text-sm ${(settings.theme === "dark") === o.v ? "btn-primary" : "btn-outline"}`}
                >
                  {o.l}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
            <span className="text-sm font-semibold">Cycles per day</span>
            <div className="flex gap-2" role="group" aria-label="Cycles per day">
              {[1, 2, 3, 4].map((n) => (
                <Button
                  key={n}
                  variant="unstyled"
                  size="content"
                  aria-pressed={settings.daily_cycles === n}
                  onClick={() => setSettings((cur) => ({ ...cur, daily_cycles: n }))}
                  className={`btn size-11 text-sm ${settings.daily_cycles === n ? "btn-primary" : "btn-outline"}`}
                >
                  {n}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 py-4 sm:grid-cols-2">
            {(["listening", "reading", "words", "speaking", "writing"] as const).map((activity) => (
              <label key={activity} className="grid gap-2 text-sm font-semibold">
                {activity.charAt(0).toUpperCase() + activity.slice(1)} minutes
                <input
                  type="number"
                  min={1}
                  max={240}
                  aria-label={`${activity} duration`}
                  className="field"
                  value={settings[`${activity}_duration`]}
                  onChange={(e) =>
                    setSettings((cur) => ({
                      ...cur,
                      [`${activity}_duration`]: Number(e.target.value),
                    }))
                  }
                />
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between gap-4 py-4">
            <label htmlFor="notifications" className="text-sm font-semibold">
              Activity-end bell
            </label>
            <Switch
              id="notifications"
              checked={settings.notifications_enabled}
              onCheckedChange={(value) =>
                setSettings((cur) => ({ ...cur, notifications_enabled: value }))
              }
            />
          </div>
          <label className="grid gap-2 py-4 text-sm font-semibold">
            Preferred language
            <select
              aria-label="Preferred language"
              className="field"
              value={settings.preferred_language}
              onChange={(e) =>
                setSettings((cur) => ({ ...cur, preferred_language: e.target.value }))
              }
            >
              <option value="en">English</option>
              <option value="ar">Arabic</option>
            </select>
          </label>
          <Button
            className="mt-4"
            disabled={preferences.isPending}
            onClick={() => preferences.mutate()}
          >
            {preferences.isPending ? "Saving…" : "Save preferences"}
          </Button>
        </div>
      </section>

      <section className="surface-card mt-6 p-5 sm:p-6" aria-labelledby="account-h">
        <h2 id="account-h" className="text-lg font-semibold">
          Account
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Downloading your data and deleting your account are coming soon. Deleting will always ask
          you to confirm first.
        </p>
        <Button
          variant="unstyled"
          size="content"
          onClick={() =>
            signOut(navigate, queryClient).catch(() =>
              toast.error("We couldn’t sign you out. Please try again."),
            )
          }
          className="btn btn-outline mt-4 min-h-12 w-full sm:w-auto sm:px-6"
        >
          Sign out
        </Button>
      </section>
    </div>
  );
}
