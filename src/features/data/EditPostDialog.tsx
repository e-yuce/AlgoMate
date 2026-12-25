import React, { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import { parseOptionalNonNegativeNumber } from "@/domain/csvSchema";
import { fromPublishTimeInput, toPublishTimeInput } from "@/domain/publishTime";
import { PostFormat, PostRecord } from "@/domain/types";
import { PublishTimeInput } from "@/features/data/PublishTimeInput";
import { useWorkspace } from "@/features/workspace/WorkspaceContext";

const COUNT_FIELDS = [
  { key: "reach", label: "Reach" },
  { key: "saves", label: "Saves" },
  { key: "comments", label: "Comments" },
  { key: "shares", label: "Shares" },
] as const;

const LABEL_CLASS = "mb-1 block text-xs font-semibold text-slate-700";

const toInput = (value: number | null) => (value === null ? "" : String(value));
const toNumber = (value: string) => parseOptionalNonNegativeNumber(value).value;

export function EditPostDialog({ post, onClose }: { post: PostRecord; onClose: () => void }) {
  const { accounts, activeExperiments, updatePost } = useWorkspace();
  const timezone = accounts.find((a) => a.id === post.accountId)?.timezone ?? "Europe/Istanbul";
  const savedTime = toPublishTimeInput(post.publishedAt, timezone);

  const [title, setTitle] = useState(post.title);
  const [format, setFormat] = useState<PostFormat>(post.format);
  const [topic, setTopic] = useState(post.topic);
  const [publishedAt, setPublishedAt] = useState(savedTime);
  const [windowHours, setWindowHours] = useState(toInput(post.measurementWindowHours));
  const [counts, setCounts] = useState({
    reach: toInput(post.reach),
    saves: toInput(post.saves),
    comments: toInput(post.comments),
    shares: toInput(post.shares),
  });
  const [saving, setSaving] = useState(false);

  const usedInExperiment = activeExperiments.some(
    (e) =>
      e.outcome?.matchedPostId === post.id || e.baselineSnapshot.referencePostIds.includes(post.id),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const timeChanged = publishedAt !== savedTime;
    const published = timeChanged
      ? fromPublishTimeInput(publishedAt, timezone)
      : post.publishedAt;
    if (!published) {
      toast.error("Please enter a valid publish date and time.");
      return;
    }
    const nextTopic = topic.trim() || "General";
    setSaving(true);
    try {
      await updatePost({
        ...post,
        title: title.trim() || `${format} · ${nextTopic}`,
        format,
        topic: nextTopic,
        publishedAt: published,
        hasExplicitTimezone: timeChanged || post.hasExplicitTimezone,
        measurementWindowHours: toNumber(windowHours),
        reach: toNumber(counts.reach),
        saves: toNumber(counts.saves),
        comments: toNumber(counts.comments),
        shares: toNumber(counts.shares),
      });
      onClose();
    } catch {
      toast.error("Could not save the changes. Please try again.");
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Post</DialogTitle>
          <DialogDescription>
            Post ID {post.externalPostId} cannot be changed. Leave unmeasured numbers blank.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <label htmlFor="edit-title" className={LABEL_CLASS}>
              Post Title
            </label>
            <Input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-format" className={LABEL_CLASS}>
                Format
              </label>
              <Select value={format} onValueChange={(v) => setFormat(v as PostFormat)}>
                <SelectTrigger id="edit-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Carousel">Carousel</SelectItem>
                  <SelectItem value="Reel">Reel</SelectItem>
                  <SelectItem value="Image">Image</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label htmlFor="edit-topic" className={LABEL_CLASS}>
                Topic / Pillar
              </label>
              <Input id="edit-topic" value={topic} onChange={(e) => setTopic(e.target.value)} />
            </div>
            <PublishTimeInput
              id="edit-published"
              value={publishedAt}
              timezone={timezone}
              onChange={setPublishedAt}
            />
            <div>
              <label htmlFor="edit-window" className={LABEL_CLASS}>
                Window (h)
              </label>
              <Input
                id="edit-window"
                type="number"
                min={1}
                step="any"
                value={windowHours}
                onChange={(e) => setWindowHours(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COUNT_FIELDS.map(({ key, label }) => (
              <div key={key}>
                <label htmlFor={`edit-${key}`} className={LABEL_CLASS}>
                  {label}
                </label>
                <Input
                  id={`edit-${key}`}
                  type="number"
                  min={0}
                  step="any"
                  value={counts[key]}
                  onChange={(e) => setCounts((prev) => ({ ...prev, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>

          {usedInExperiment && (
            <p className="text-xs text-amber-700">
              An experiment uses this post. Results already saved in Experiments will not change.
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
