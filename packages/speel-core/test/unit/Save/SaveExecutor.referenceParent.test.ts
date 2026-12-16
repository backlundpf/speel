// test/unit/Save/SaveExecutor.referenceParent.test.ts
import { describe, it, expect } from "vitest";
import { DbContext, ModelBuilder, initSpeelDbContext } from "../../../src/index.js";
import { FakeStorageProvider } from "../fakes/FakeStorageProvider.js";

class Program {
  Id?: number;
  Title?: string;
}

class Project {
  Id?: number;
  Title?: string;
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
      e.hasOne(Program, (x) => x.Program).withMany();
    });
  }
}

describe("save of new child referencing new parent", () => {
  it("writes the parent's new id into the child's reference FK", async () => {
    const provider = new FakeStorageProvider();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const program = Object.assign(new Program(), { Title: "P" });
    const project = Object.assign(new Project(), { Title: "C", Program: program });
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