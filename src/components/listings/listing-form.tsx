"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  dhakaDateTimeLocalToIso,
  formatDhakaDateTime,
  toDhakaDateTimeLocal,
} from "@/lib/format-date";
import { LISTING_CATEGORIES, type ListingIntent } from "@/lib/validators/listing";

type InitialListing = {
  id: string;
  title: string;
  description: string;
  category: string;
  servings: number;
  expiresAt: string | null;
  pickupDeadline: string | null;
  area: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  status: string;
};

type DraftResult = {
  mode: "live" | "fallback";
  provider?: string;
  model?: string;
  generatedAt: string;
  missingFields: string[];
  draft: { title: string; description: string };
  notice?: string;
};

type PhotoDraftResult = {
  mode: "live" | "fallback";
  provider?: string;
  model?: string;
  generatedAt: string;
  suggestion: { title: string; category: string } | null;
  notice: string;
};

type Props = {
  mode: "create" | "edit";
  initial?: InitialListing;
};

export function ListingForm({ mode, initial }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [servings, setServings] = useState(initial ? String(initial.servings) : "");
  const [category, setCategory] = useState(initial?.category ?? LISTING_CATEGORIES[0]);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [expiresAt, setExpiresAt] = useState(
    initial?.expiresAt ? toDhakaDateTimeLocal(initial.expiresAt) : "",
  );
  const [pickupDeadline, setPickupDeadline] = useState(
    initial?.pickupDeadline ? toDhakaDateTimeLocal(initial.pickupDeadline) : "",
  );
  const [area, setArea] = useState(initial?.area ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [lat, setLat] = useState(initial?.lat === null || initial?.lat === undefined ? "" : String(initial.lat));
  const [lng, setLng] = useState(initial?.lng === null || initial?.lng === undefined ? "" : String(initial.lng));
  const [busyIntent, setBusyIntent] = useState<ListingIntent | null>(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [success, setSuccess] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [draftResult, setDraftResult] = useState<DraftResult | null>(null);
  const [draftLanguage, setDraftLanguage] = useState<"en" | "bn">("en");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoResult, setPhotoResult] = useState<PhotoDraftResult | null>(null);

  async function generateDraft() {
    setDraftBusy(true);
    setDraftError("");
    try {
      const response = await fetch("/api/agents/listing-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          servings: servings ? Number(servings) : null,
          expiresAt,
          pickupDeadline,
          description,
          language: draftLanguage,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setDraftError(data.error ?? "Could not generate draft.");
        return;
      }
      setDraftResult(data as DraftResult);
    } catch {
      setDraftError("Network error while contacting the listing assistant.");
    } finally {
      setDraftBusy(false);
    }
  }

  async function suggestFromPhoto() {
    if (!photo) {
      setPhotoError("Choose a food photo first.");
      return;
    }
    setPhotoBusy(true);
    setPhotoError("");
    setPhotoResult(null);
    try {
      const body = new FormData();
      body.set("photo", photo);
      const response = await fetch("/api/agents/photo-draft", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setPhotoError(data.error ?? "Could not analyze this photo.");
        return;
      }
      setPhotoResult(data as PhotoDraftResult);
    } catch {
      setPhotoError("Network error while contacting the photo assistant.");
    } finally {
      setPhotoBusy(false);
    }
  }

  function applyPhotoSuggestion() {
    if (!photoResult?.suggestion) return;
    setTitle(photoResult.suggestion.title);
    setCategory(photoResult.suggestion.category);
    setSuccess("Photo suggestions applied. Review them before publishing.");
  }

  function applyDraft() {
    if (!draftResult) return;
    if (draftResult.draft.title) setTitle(draftResult.draft.title);
    if (draftResult.draft.description) setDescription(draftResult.draft.description);
    setSuccess("Draft applied to title and food details. Review before publishing.");
  }

  async function submitWithIntent(intent: ListingIntent) {
    setBusyIntent(intent);
    setError("");
    setFieldErrors({});
    setSuccess("");

    if (intent === "publish" && !expiresAt.trim()) {
      setFieldErrors({ expiresAt: ["Expiry date and time is required."] });
      setError("Expiry date and time is required.");
      setBusyIntent(null);
      return;
    }

    if (intent === "publish" && !pickupDeadline.trim()) {
      setFieldErrors({ pickupDeadline: ["Pickup deadline is required."] });
      setError("Pickup deadline is required.");
      setBusyIntent(null);
      return;
    }

    const payload = {
      title,
      description,
      category,
      servings: Number(servings),
      expiresAt: expiresAt.trim() ? dhakaDateTimeLocalToIso(expiresAt) : "",
      pickupDeadline: pickupDeadline.trim() ? dhakaDateTimeLocalToIso(pickupDeadline) : "",
      area,
      address,
      lat: lat.trim() ? Number(lat) : "",
      lng: lng.trim() ? Number(lng) : "",
      intent,
    };

    try {
      const url = mode === "edit" && initial ? `/api/listings/${initial.id}` : "/api/listings";
      const response = await fetch(url, {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Could not save listing.");
        if (data.fieldErrors && typeof data.fieldErrors === "object") {
          setFieldErrors(data.fieldErrors);
        }
        setBusyIntent(null);
        return;
      }

      setSuccess(
        intent === "publish"
          ? "Listing published and visible to verified charities."
          : "Draft saved.",
      );
      router.push("/dashboard/donor");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setBusyIntent(null);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitWithIntent("publish");
  }

  const fieldError = (name: string) => fieldErrors[name]?.[0];

  return (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <form onSubmit={onSubmit} style={cardStyle} noValidate>
        <div style={fieldStyle}>
          <label htmlFor="listing-title" style={labelStyle}>Food name</label>
          <input
            id="listing-title"
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Cooked rice and lentils"
            maxLength={160}
            required
            style={inputStyle}
          />
          {fieldError("title") && <span style={errorTextStyle}>{fieldError("title")}</span>}
        </div>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <div style={fieldStyle}>
            <label htmlFor="listing-servings" style={labelStyle}>Servings</label>
            <input
              id="listing-servings"
              name="servings"
              type="number"
              min={1}
              max={10000}
              step={1}
              value={servings}
              onChange={(event) => setServings(event.target.value)}
              placeholder="20"
              required
              style={inputStyle}
            />
            {fieldError("servings") && <span style={errorTextStyle}>{fieldError("servings")}</span>}
          </div>

          <div style={fieldStyle}>
            <span style={labelStyle}>Category</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {LISTING_CATEGORIES.map((option) => {
                const selected = category === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setCategory(option)}
                    style={{
                      minHeight: 36,
                      paddingInline: 14,
                      borderRadius: 999,
                      border: selected ? "1px solid var(--green)" : "1px solid var(--border)",
                      background: selected ? "#e7f4ea" : "#fff",
                      color: selected ? "var(--green)" : "var(--ink)",
                      font: "inherit",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {fieldError("category") && <span style={errorTextStyle}>{fieldError("category")}</span>}
          </div>
        </div>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
          <div style={fieldStyle}>
            <label htmlFor="listing-expires" style={labelStyle}>
              Expires at <span style={{ color: "var(--muted)", fontWeight: 500 }}>(Asia/Dhaka)</span>
            </label>
            <input
              id="listing-expires"
              name="expiresAt"
              type="datetime-local"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              required
              style={inputStyle}
            />
            {fieldError("expiresAt") && <span style={errorTextStyle}>{fieldError("expiresAt")}</span>}
          </div>

          <div style={fieldStyle}>
            <label htmlFor="listing-pickup" style={labelStyle}>
              Pickup deadline <span style={{ color: "var(--muted)", fontWeight: 500 }}>(Asia/Dhaka)</span>
            </label>
            <input
              id="listing-pickup"
              name="pickupDeadline"
              type="datetime-local"
              value={pickupDeadline}
              onChange={(event) => setPickupDeadline(event.target.value)}
              required
              style={inputStyle}
            />
            {fieldError("pickupDeadline") && (
              <span style={errorTextStyle}>{fieldError("pickupDeadline")}</span>
            )}
          </div>
        </div>

        <div style={fieldStyle}>
          <label htmlFor="listing-description" style={labelStyle}>Food details</label>
          <textarea
            id="listing-description"
            name="description"
            rows={4}
            maxLength={1200}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe the food, packaging, storage condition, and known allergens in your own words."
            style={{ ...inputStyle, minHeight: 110, resize: "vertical" }}
          />
          {fieldError("description") && <span style={errorTextStyle}>{fieldError("description")}</span>}
        </div>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
          <div style={fieldStyle}>
            <label htmlFor="listing-area" style={labelStyle}>Pickup area</label>
            <input
              id="listing-area"
              name="area"
              value={area}
              onChange={(event) => setArea(event.target.value)}
              maxLength={120}
              placeholder="Neighborhood or district"
              style={inputStyle}
            />
            {fieldError("area") && <span style={errorTextStyle}>{fieldError("area")}</span>}
          </div>
          <div style={fieldStyle}>
            <label htmlFor="listing-address" style={labelStyle}>Exact pickup address</label>
            <input
              id="listing-address"
              name="address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              maxLength={500}
              placeholder="Street address and pickup instructions"
              style={inputStyle}
            />
            {fieldError("address") && <span style={errorTextStyle}>{fieldError("address")}</span>}
          </div>
        </div>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
          <div style={fieldStyle}>
            <label htmlFor="listing-lat" style={labelStyle}>Pickup latitude</label>
            <input
              id="listing-lat"
              name="lat"
              type="number"
              step="any"
              value={lat}
              onChange={(event) => setLat(event.target.value)}
              style={inputStyle}
            />
            {fieldError("lat") && <span style={errorTextStyle}>{fieldError("lat")}</span>}
          </div>

          <div style={fieldStyle}>
            <label htmlFor="listing-lng" style={labelStyle}>Pickup longitude</label>
            <input
              id="listing-lng"
              name="lng"
              type="number"
              step="any"
              value={lng}
              onChange={(event) => setLng(event.target.value)}
              style={inputStyle}
            />
            {fieldError("lng") && <span style={errorTextStyle}>{fieldError("lng")}</span>}
          </div>
        </div>

        {error && (
          <p role="alert" style={{ color: "#b42318", margin: 0, fontWeight: 600 }}>
            {error}
          </p>
        )}
        {success && (
          <p role="status" style={{ color: "var(--green)", margin: 0, fontWeight: 600 }}>
            {success}
          </p>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, paddingTop: 4 }}>
          <button
            type="submit"
            disabled={busyIntent !== null}
            className="button"
            style={{
              background: "var(--green)",
              color: "#fff",
              border: 0,
              cursor: busyIntent ? "not-allowed" : "pointer",
            }}
          >
            {busyIntent === "publish" ? "Publishing…" : mode === "edit" ? "Save & publish" : "Publish listing"}
          </button>

          <button
            type="button"
            disabled={busyIntent !== null}
            onClick={() => void submitWithIntent("draft")}
            className="button button-white"
            style={{ cursor: busyIntent ? "not-allowed" : "pointer" }}
          >
            {busyIntent === "draft" ? "Saving…" : "Save as draft"}
          </button>

          <Link href="/dashboard/donor" className="button button-white">
            Cancel
          </Link>
        </div>
      </form>

      <aside style={{ ...cardStyle, gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 24,
              paddingInline: 10,
              borderRadius: 999,
              background: "#e7f4ea",
              color: "var(--green)",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            AI assistant · optional
          </span>
          {draftResult && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 24,
                paddingInline: 10,
                borderRadius: 999,
                background: draftResult.mode === "live" ? "#dcfce7" : "#f1f5f2",
                color: draftResult.mode === "live" ? "#166534" : "#475569",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {draftResult.mode === "live"
                ? `Live · ${draftResult.provider ?? "AI"} (${draftResult.model ?? "model"})`
                : "Fallback · verified facts"}
              {" · "}{formatDhakaDateTime(draftResult.generatedAt)}
            </span>
          )}
        </div>
        <h2 style={{ margin: 0, fontSize: 18 }}>Listing draft</h2>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
          Turn your entered food details into a clear title and description. AI never fills in expiry,
          ingredients, allergens, or storage conditions.
        </p>
        <div>
          <label style={{ ...fieldStyle, maxWidth: 220, marginBottom: 10 }}>
            Draft language
            <select
              value={draftLanguage}
              onChange={(event) => setDraftLanguage(event.target.value as "en" | "bn")}
              style={inputStyle}
            >
              <option value="en">English</option>
              <option value="bn">বাংলা (Bangla)</option>
            </select>
          </label>
          <button
            type="button"
            disabled={draftBusy}
            onClick={() => void generateDraft()}
            className="button button-white"
            style={{ cursor: draftBusy ? "not-allowed" : "pointer" }}
          >
            {draftBusy ? "Generating…" : "Generate draft"}
          </button>
        </div>

        {draftError && (
          <p role="alert" style={{ margin: 0, color: "#b42318", fontSize: 13, fontWeight: 600 }}>
            {draftError}
          </p>
        )}

        {draftResult && (
          <div style={{ display: "grid", gap: 10, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            {draftResult.notice && (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>{draftResult.notice}</p>
            )}
            {draftResult.missingFields.length > 0 && (
              <p style={{ margin: 0, color: "#9a3412", fontSize: 13, fontWeight: 600 }}>
                Missing: {draftResult.missingFields.join(", ")}
              </p>
            )}
            <div style={{ background: "#f8faf8", border: "1px solid var(--border)", borderRadius: 10, padding: 12 }}>
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>Suggested title</div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{draftResult.draft.title}</div>
              <div style={{ fontSize: 12, color: "var(--muted)", margin: "10px 0 4px" }}>Suggested details</div>
              <div style={{ fontSize: 14 }}>{draftResult.draft.description}</div>
            </div>
            <div>
              <button
                type="button"
                onClick={applyDraft}
                className="button"
                style={{ background: "var(--green)", color: "#fff", border: 0, cursor: "pointer" }}
              >
                Apply to title &amp; details
              </button>
            </div>
          </div>
        )}
      </aside>

      <aside style={{ ...cardStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Photo-assisted drafting</h2>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
          Use a JPEG, PNG, or WebP up to 2 MB. Avoid people or documents. The photo is stripped of metadata before it is sent to your configured AI provider. Suggestions are never applied automatically and do not assess safety.
        </p>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            setPhoto(event.target.files?.[0] ?? null);
            setPhotoResult(null);
            setPhotoError("");
          }}
          style={{ font: "inherit" }}
        />
        <button
          type="button"
          disabled={photoBusy}
          onClick={() => void suggestFromPhoto()}
          className="button button-white"
          style={{ cursor: photoBusy ? "not-allowed" : "pointer" }}
        >
          {photoBusy ? "Analyzing…" : "Suggest title and category"}
        </button>
        {photoError && <p role="alert" style={errorTextStyle}>{photoError}</p>}
        {photoResult && (
          <div role="status" style={{ display: "grid", gap: 8 }}>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 12 }}>
              {photoResult.mode === "live"
                ? `Live · ${photoResult.provider ?? "AI"}${photoResult.model ? ` / ${photoResult.model}` : ""}`
                : "Fallback"}
              {" · "}{formatDhakaDateTime(photoResult.generatedAt)}
            </p>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>{photoResult.notice}</p>
            {photoResult.suggestion && (
              <>
                <p style={{ margin: 0 }}>
                  Suggested: <strong>{photoResult.suggestion.title}</strong> · {photoResult.suggestion.category}
                </p>
                <button
                  type="button"
                  onClick={applyPhotoSuggestion}
                  className="button"
                  style={{ background: "var(--green)", color: "#fff", border: 0, cursor: "pointer", justifySelf: "start" }}
                >
                  Apply photo suggestions
                </button>
              </>
            )}
          </div>
        )}
      </aside>

      <aside style={{ ...cardStyle, gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Before you publish</h2>
        <ul style={{ margin: 0, paddingLeft: 18, color: "var(--muted)", fontSize: 14, display: "grid", gap: 6 }}>
          <li>Servings must be greater than zero.</li>
          <li>Expiry time is required and must be in the future.</li>
          <li>Pickup deadline cannot be later than expiry time.</li>
          <li>Times are entered in Asia/Dhaka and stored in UTC.</li>
          <li>AI text is a draft, not a food safety check.</li>
        </ul>
      </aside>
    </div>
  );
}

const cardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 24,
  display: "grid",
  gap: 18,
} as const;

const fieldStyle = { display: "grid", gap: 7 } as const;
const labelStyle = { fontSize: 14, fontWeight: 600, color: "var(--ink)" } as const;
const inputStyle = {
  width: "100%",
  minHeight: 44,
  border: "1px solid var(--border)",
  borderRadius: 9,
  padding: "9px 12px",
  background: "#fff",
  font: "inherit",
} as const;
const errorTextStyle = { color: "#b42318", fontSize: 13 } as const;
