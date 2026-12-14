// Shared by both layout fixtures: a real SpeelTable twice over the same rows, once plain and
// once with row actions, so a spec can compare the two rows' heights in the skin under test.
import * as React from "react";
import { DbContext, ModelBuilder } from "@speel/core";
import { FakeStorageProvider } from "@speel/core/testing";
import { SpeelProvider, SpeelTable, type SpeelUIAdapter } from "@speel/react";

class Item {
  Id?: number;
  Title?: string;
}
class ItemContext extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.entity(Item, (b) => {
      b.toList("Items");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title)
        .isText()
        .hasDisplayName("Title");
    });
  }
}

const items = [
  Object.assign(new Item(), { Id: 1, Title: "First" }),
  Object.assign(new Item(), { Id: 2, Title: "Second" }),
];
const noop = (): void => undefined;

export function RowActionTables({ ui }: { ui: SpeelUIAdapter }): JSX.Element {
  const db = React.useMemo(
    () => new ItemContext({ provider: new FakeStorageProvider() }),
    [],
  );
  return (
    <SpeelProvider db={db} ui={ui}>
      <section
        data-scenario="speel-plain"
        style={{ width: 600, marginBottom: 24 }}
      >
        <SpeelTable of={Item} items={items} columns={[{ key: "Title" }]} />
      </section>
      <section
        data-scenario="speel-actions"
        style={{ width: 600, marginBottom: 24 }}
      >
        <SpeelTable
          of={Item}
          items={items}
          columns={[{ key: "Title" }]}
          rowActions={{ onEdit: noop, onDelete: noop }}
        />
      </section>
    </SpeelProvider>
  );
}
