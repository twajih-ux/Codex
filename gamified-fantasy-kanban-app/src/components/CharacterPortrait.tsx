"use client";

import Image from "next/image";

export type PortraitCharacter = "alaric" | "sylphine";

const PORTRAITS: Record<PortraitCharacter, { src: string; name: string; description: string; alt: string }> = {
  alaric: {
    src: "/portraits/alaric.png",
    name: "Alaric",
    description: "The knight who keeps showing up.",
    alt: "Temporary pixel-art portrait for Alaric, a pale-haired adventurer.",
  },
  sylphine: {
    src: "/portraits/sylphine.png",
    name: "Sylphine",
    description: "The Ember Sage.",
    alt: "Temporary pixel-art portrait for Sylphine, the Ember Sage.",
  },
};

export function PortraitImage({ character, size = 96, className = "" }: { character: PortraitCharacter; size?: number; className?: string }) {
  const portrait = PORTRAITS[character];
  return (
    // Pixel art is deliberately enlarged without smoothing.
    <Image
      src={portrait.src}
      alt={portrait.alt}
      width={size}
      height={size}
      unoptimized
      className={className}
      style={{ width: size, height: size, imageRendering: "pixelated", objectFit: "contain" }}
    />
  );
}

export function CharacterPortrait({ character }: { character: PortraitCharacter }) {
  const portrait = PORTRAITS[character];
  return (
    <article className="panel flex items-center gap-3 p-3 sm:flex-col sm:justify-center sm:text-center lg:flex-col">
      <div className="shrink-0 rounded-xl border border-gold/35 bg-[#f7efd9] p-1.5 shadow-inner">
        <PortraitImage character={character} size={144} />
      </div>
      <div className="min-w-0">
        <h3 className="title-carve text-lg">{portrait.name}</h3>
        <p className="mt-1 text-xs leading-relaxed text-parchment-dim">{portrait.description}</p>
        <p className="mt-2 font-pixel text-[9px] uppercase tracking-[0.12em] text-gold/75">Portrait · temporary CC0 art</p>
      </div>
    </article>
  );
}
