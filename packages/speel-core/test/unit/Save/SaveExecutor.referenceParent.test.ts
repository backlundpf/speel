// test/unit/Save/SaveExecutor.referenceParent.test.ts
import { describe, it, expect } from "vitest";
import {
  DbContext,
  ModelBuilder,
  initSpeelDbContext,
} from "../../../src/index.js";
import { FakeStorageProvider } from "../fakes/FakeStorageProvider.js";

class Program {
  Id?: number;
  Title?: string;
}

class Project {
  Id?: number;
  Title?: string;
  Tags?: Program[];
  TagsId?: number[];
  Program?: Program | null;
  ProgramId?: number | null;
}

class Ctx extends DbContext {
  programs = this.set(Program);
  projects = this.set(Project);
  protected override onModelCreating(b: ModelBuilder): void {
    b.entity(Program, (e) => {
      e.toList("Programs");
      e.property((x) => x.Title).isText();
    });
    b.entity(Project, (e) => {
      e.toList("Projects");
      e.property((x) => x.Title).isText();
      e.hasMany(Program, (x) => x.Tags).withMany();
      e.hasOne(Program, (x) => x.Program).withMany();
    });
  }
}

describe("save of new child referencing new parent", () => {
  it("preserves saved and newly added targets in a multi-lookup", async () => {
    const provider = new FakeStorageProvider();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const saved = Object.assign(new Program(), { Title: "saved" });
    ctx.programs.add(saved);
    await ctx.saveChangesAsync();
    const added = Object.assign(new Program(), { Title: "new" });
    ctx.programs.add(added);
    ctx.projects.add(
      Object.assign(new Project(), { Title: "C", Tags: [saved, added] }),
    );
    await ctx.saveChangesAsync();
    const reader = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const rows = await reader.projects.toArrayAsync();
    expect(rows[0]?.TagsId).toEqual([saved.Id, added.Id]);
  });

  it("moves an existing project to a newly added program", async () => {
    const provider = new FakeStorageProvider();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const old = Object.assign(new Program(), { Title: "old" });
    ctx.programs.add(old);
    await ctx.saveChangesAsync();
    const project: Project = Object.assign(new Project(), {
      Title: "C",
      Program: old,
    });
    ctx.projects.add(project);
    await ctx.saveChangesAsync();
    const added = Object.assign(new Program(), { Title: "new" });
    ctx.programs.add(added);
    project.Program = added;
    await ctx.saveChangesAsync();
    const reader = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const rows = await reader.projects.toArrayAsync();
    expect(rows[0]?.ProgramId).toBe(added.Id);
  });

  it("writes the parent's new id into the child's reference FK", async () => {
    const provider = new FakeStorageProvider();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const program = Object.assign(new Program(), { Title: "P" });
    const project = Object.assign(new Project(), {
      Title: "C",
      Program: program,
    });
    ctx.programs.add(program);
    ctx.projects.add(project);

    await ctx.saveChangesAsync();

    expect(program.Id).toBeDefined();
    expect(project.ProgramId).toBe(program.Id);
    const reader = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const rows = await reader.projects.toArrayAsync();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.ProgramId).toBe(program.Id);
  });
});
