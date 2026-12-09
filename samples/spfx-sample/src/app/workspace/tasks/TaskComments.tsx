import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { TaskComment } from "../../../entities/TaskComment";
import { errMsg } from "../../shared/errors";

/** Oldest first; a comment SharePoint has not stamped yet (just posted) goes last. */
const byCreated = (a: TaskComment, b: TaskComment): number =>
  (a.Created?.getTime() ?? Infinity) - (b.Created?.getTime() ?? Infinity);

const list: React.CSSProperties = {
  listStyle: "none",
  margin: "8px 0",
  padding: 0,
  display: "grid",
  gap: 12,
};

/** A task's discussion: what has been said, and a box to add to it. */
export const TaskComments: React.FC<{ taskId: number }> = ({ taskId }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [comments, setComments] = React.useState<TaskComment[] | null>(null);
  const [text, setText] = React.useState("");
  const [posting, setPosting] = React.useState(false);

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
    <section style={{ marginTop: 24 }}>
      <h3 style={{ margin: "0 0 4px" }}>Comments</h3>
      {comments === null ? (
        <ui.Spinner label="Loading comments…" />
      ) : comments.length === 0 ? (
        <p>No comments yet.</p>
      ) : (
        <ol aria-label="Comments" style={list}>
          {comments.map((c, i) => (
            <li key={c.Id ?? `new-${i}`}>
              <div style={{ fontWeight: 600 }}>
                {c.Author?.Title ?? "Unknown"}{" "}
                <span style={{ fontWeight: 400, opacity: 0.7 }}>
                  {c.Created ? c.Created.toLocaleString() : "Just now"}
                </span>
              </div>
              <div style={{ whiteSpace: "pre-wrap" }}>{c.Body}</div>
            </li>
          ))}
        </ol>
      )}
      <ui.TextInput
        label="Add a comment"
        multiline
        value={text}
        onChange={setText}
      />
      <div style={{ marginTop: 8 }}>
        <ui.Button
          text="Post comment"
          appearance="primary"
          disabled={posting || text.trim() === ""}
          onClick={() => void post()}
        />
      </div>
    </section>
  );
};
