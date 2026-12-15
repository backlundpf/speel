import { it, expect } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { DbContext, ModelBuilder } from "@speel/core";
import { SpeelProvider } from "../src/SpeelProvider.js";
import { SpeelForm } from "../src/form/SpeelForm.js";
import type { FormSection } from "../src/form/EntityFormBody.js";
import { fakeAdapter } from "./fakeAdapter.js";
import { makeFakeProvider } from "./fakeProvider.js";

// A read-only form reads only the relationships it shows: one it does not show may live in a
// list the user cannot read (SharePoint refuses it), and nothing on screen needs it. An edit
// form still loads every navigation, so a save never clears one it did not show.

class Program {
  Id?: number;
  Title?: string;
  OwnedProjects?: Project[];
}
class Project {
  Id?: number;
  Title?: string;
  Program?: Program;
  ProgramId?: number;
}
class Ctx extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.entity(Program, (b) => {
      b.toList("Programs");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title).isText();
      b.hasMany(Project, (e) => e.OwnedProjects).withOne((p) => p.Program);
    });
    mb.entity(Project, (b) => {
      b.toList("Projects");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title).isText();
      b.hasOne(Program, (e) => e.Program).withMany((p) => p.OwnedProjects);
    });
  }
}

type FormProps = {
  mode: "view" | "edit";
  fields?: string[];
  exclude?: string[];
  sections?: FormSection[];
};

/** Renders a form over program 9 and returns the lists it has read, once settled. */
async function listsRead(props: FormProps): Promise<string[]> {
  const provider = makeFakeProvider({
    Programs: [{ ID: 9, Title: "Alpha" }],
    Projects: [{ ID: 1, Title: "A", ProgramId: 9 }],
  });
  const ctx = new Ctx({ provider } as never);
  const prog = Object.assign(new Program(), { Id: 9, Title: "Alpha" });
  const { container } = render(
    <SpeelProvider db={ctx as never} ui={fakeAdapter}>
      <SpeelForm entity={prog} allowEdit={false} {...props} />
    </SpeelProvider>,
  );
  await waitFor(() => expect(container.querySelector("form")).not.toBeNull());
  // The load effect runs after the first paint; give it a few turns to read.
  await new Promise((r) => setTimeout(r, 50));
  return provider.queries.map((q) => q.list);
}

it("a view form that does not show a collection never reads its list", async () => {
  expect(await listsRead({ mode: "view", fields: ["Title"] })).not.toContain(
    "Projects",
  );
});

it("a view form's sections decide what it reads", async () => {
  expect(
    await listsRead({
      mode: "view",
      sections: [{ title: "Basics", fields: ["Title"] }],
    }),
  ).not.toContain("Projects");
});

it("a view form reads nothing it excludes", async () => {
  expect(
    await listsRead({ mode: "view", exclude: ["OwnedProjects"] }),
  ).not.toContain("Projects");
});

it("a view form still loads a collection it shows", async () => {
  expect(
    await listsRead({ mode: "view", fields: ["Title", "OwnedProjects"] }),
  ).toContain("Projects");
});

it("an edit form loads every navigation, shown or not", async () => {
  expect(await listsRead({ mode: "edit", fields: ["Title"] })).toContain(
    "Projects",
  );
});
