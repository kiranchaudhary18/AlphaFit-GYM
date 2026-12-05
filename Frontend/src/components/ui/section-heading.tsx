type SectionHeadingProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  align?: "left" | "center";
  level?: 1 | 2 | 3;
  headingId?: string;
};

export function SectionHeading({
  align = "left",
  description,
  eyebrow,
  headingId,
  level = 2,
  title,
}: SectionHeadingProps) {
  const centered = align === "center";
  const HeadingTag = `h${level}` as const;

  return (
    <header className={`grid gap-3 ${centered ? "justify-items-center text-center" : ""}`}>
      {eyebrow ? (
        <p className="text-sm font-bold uppercase tracking-[0.14em] text-charcoal">
          {eyebrow}
        </p>
      ) : null}
      <HeadingTag className="text-heading-xl text-charcoal" id={headingId}>
        {title}
      </HeadingTag>
      {description ? (
        <p
          className={`text-body-lg text-text-secondary ${
            centered ? "max-w-2xl" : "max-w-3xl"
          }`}
        >
          {description}
        </p>
      ) : null}
    </header>
  );
}
