import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { TaskComment } from "../../../entities/TaskComment";
import { errMsg } from "../../shared/errors";
import { PersonaName } from "../../shared/PersonaName";

/** Oldest first; a comment SharePoint has not stamped yet (just posted) goes last. */
const byCreated = (a: TaskComment, b: TaskComment): number =>
  (a.Created?.getTime() ?? Infinity) - (b.Created?.getTime() ?? Infinity);

/** A task's discussion: what has been said, and a box to add to it. */
export const TaskComments: React.FC<{ taskId: number }> = ({ taskId }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [comments, setComments] = React.useState<TaskComment[] | null>(null);
  const [text, setText] = React.useState("");
  const [posting, setPosting] = React.useState(false);
  // Post with nothing written says so on the box, rather than a disabled button that
  // hides why (and that read as nearly invisible).
  const [empty, setEmpty] = React.useState(false);

  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const load = React.useCallback(async () => {
    const rows = await db
      .set(TaskComment)
      .where((c) => c.TaskId.eq(taskId))
      .include((c) => c.Author)
      .toArrayAsync();
    if (alive.current) setComments([...rows].sort(byCreated));
  }, [db, taskId]);

  React.useEffect(() => {
    load().catch((e) => {
      if (alive.current)
        toast.error(errMsg(e), { title: "Could not load comments" });
    });
  }, [load]);

  // Through a scope: a post that fails leaves nothing pending, and keeps the text to retry.
  const post = async (): Promise<void> => {
    if (text.trim() === "") {
      setEmpty(true);
      return;
    }
    setPosting(true);
    try {
      const scope = db.createScope();
      scope.set(TaskComment).add(
        Object.assign(new TaskComment(), {
          Body: text.trim(),
          TaskId: taskId,
        }),
      );
      await scope.saveChangesAsync();
    } catch (e) {
      if (alive.current) {
        toast.error(errMsg(e), { title: "Could not post comment" });
        setPosting(false);
      }
      return;
    }
    if (!alive.current) return;
    setText("");
    toast.success("Comment posted");
    try {
      await load();
    } catch (e) {
      // Posted all the same: say so, rather than invite a second post.
      if (alive.current)
        toast.error(errMsg(e), { title: "Could not refresh comments" });
    } finally {
      if (alive.current) setPosting(false);
    }
  };

  return (
    <section className="pt-comments" aria-labelledby="pt-comments-title">
      <h3 id="pt-comments-title" className="pt-card-title">
        Comments
      </h3>
      {comments === null ? (
        <ui.Spinner label="Loading comments…" />
      ) : comments.length === 0 ? (
        <p className="pt-meta">No comments yet.</p>
      ) : (
        <ol aria-label="Comments" className="pt-comment-list">
          {comments.map((c, i) => (
            <li key={c.Id ?? `new-${i}`} className="pt-comment">
              <span aria-hidden>
                <PersonaName person={c.Author} size={32} coinOnly />
              </span>
              <div className="pt-comment-main">
                <div className="pt-comment-head">
                  <span className="pt-comment-name">
                    {c.Author?.Title ?? "Unknown"}
                  </span>
                  <span className="pt-meta">
                    {c.Created ? c.Created.toLocaleString() : "Just now"}
                  </span>
                </div>
                <div className="pt-prose">{c.Body}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <ui.TextInput
        label="Add a comment"
        multiline
        value={text}
        onChange={(v) => {
          setText(v);
          if (empty && v.trim() !== "") setEmpty(false);
        }}
        {...(empty ? { error: "Write a comment first." } : {})}
      />
      <div className="pt-gap-top">
        <ui.Button
          text="Post comment"
          appearance="primary"
          disabled={posting}
          onClick={() => void post()}
        />
      </div>
    </section>
  );
};
