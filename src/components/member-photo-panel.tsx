import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MemberAvatar } from "@/components/member/member-avatar";
import { getMemberPhoto, removeMemberPhoto, uploadMemberPhoto } from "@/lib/members.functions";

const MAX_BYTES = 2 * 1024 * 1024;

/** Staff-side profile photo management for a single member. */
export function MemberPhotoPanel({ memberId, memberName }: { memberId: string; memberName: string }) {
  const fetchPhoto = useServerFn(getMemberPhoto);
  const upload = useServerFn(uploadMemberPhoto);
  const remove = useServerFn(removeMemberPhoto);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const photo = useQuery({
    queryKey: ["member-photo", memberId],
    queryFn: () => fetchPhoto({ data: { id: memberId } }),
  });

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Image must be 2 MB or smaller");
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read the file"));
        reader.readAsDataURL(file);
      });
      await upload({ data: { id: memberId, data_url: dataUrl } });
      await photo.refetch();
      toast.success("Profile photo updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile photo</CardTitle>
        <CardDescription>Shown to the member throughout the member portal. JPG or PNG, up to 2 MB.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-4">
        <MemberAvatar name={memberName} photo={photo.data?.data_url ?? null} className="size-20 text-lg" />
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
          <Button variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
            <Upload className="mr-1.5 size-4" />
            {photo.data?.data_url ? "Replace photo" : "Upload photo"}
          </Button>
          {photo.data?.data_url && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await remove({ data: { id: memberId } });
                  await photo.refetch();
                  toast.success("Profile photo removed");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Could not remove the photo");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Trash2 className="mr-1.5 size-4" /> Remove
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
