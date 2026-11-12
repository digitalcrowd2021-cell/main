import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Member photo with a clean initials fallback — never a broken image. */
export function MemberAvatar({
  name,
  photo,
  className,
}: {
  name?: string | null;
  photo?: string | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border bg-muted text-sm font-semibold text-muted-foreground",
        className,
      )}
    >
      {photo ? (
        <img src={photo} alt={name ? `${name} profile photo` : "Member profile photo"} className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
