"use client";

import type { FormEvent } from "react";
import { useState } from "react";

export default function ReviewForm() {
  const [rating, setRating] = useState(0);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const photo = formData.get("photo");
    if (photo instanceof File && photo.size > 0 && (photo.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(photo.type))) {
      setError("Choisissez une photo JPEG, PNG ou WebP de moins de 5 Mo.");
      setStatus("error");
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/reviews", { method: "POST", body: formData });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Impossible d'envoyer l'avis pour le moment.");
        setStatus("error");
        return;
      }
      setStatus("sent");
    } catch {
      setError("Impossible d'envoyer l'avis pour le moment.");
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="rounded-blob bg-sage/15 p-5 text-sm leading-relaxed text-ink-soft">
        Merci pour votre retour. Il sera relu avant publication.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-4 rounded-blob bg-cream p-5 shadow-soft sm:p-6">
      <fieldset>
        <legend className="text-sm font-semibold text-ink-soft">Votre note</legend>
        <div className="mt-1 flex">
          {[1, 2, 3, 4, 5].map(value => (
            <label key={value} className="cursor-pointer">
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} required className="peer sr-only" aria-label={`${value} étoile${value > 1 ? "s" : ""} sur 5`}/>
              <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded text-3xl text-terra-deep peer-focus-visible:outline-2">{rating >= value ? "★" : "☆"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-ink-soft">
        Votre avis
        <textarea
          name="message"
          required
          maxLength={5000}
          rows={4}
          className="min-w-0 w-full max-w-full resize-none rounded-2xl border border-sand bg-linen px-4 py-3 font-normal text-ink outline-none focus:border-terra"
        />
      </label>

      <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-ink-soft">
        Ajouter une photo (facultatif)
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="min-w-0 w-full max-w-full rounded-2xl border border-sand bg-linen px-4 py-3 font-normal text-ink outline-none focus:border-terra" />
        <span className="text-xs font-normal text-ink-faint">Une photo JPEG, PNG ou WebP, 5 Mo maximum.</span>
      </label>

      {error && <p role="alert" className="text-sm font-semibold text-terra">{error}</p>}

      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-full bg-ink px-6 py-3 text-sm font-bold text-cream transition-colors hover:bg-terra disabled:cursor-wait disabled:opacity-60"
      >
        {status === "sending" ? "Envoi..." : "Envoyer l'avis"}
      </button>
    </form>
  );
}
