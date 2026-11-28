import type { FilamentManufacturer, FilamentVariant, MaterialLine, MaterialType } from '../../shared/types/foundation';
import type { FilamentCardLine } from '../../shared/ui/FilamentLineCard';

/** Presentation groups match the prototype's brand cards; accounting line IDs stay intact. */
export function buildFilamentCatalog(variants: readonly FilamentVariant[], lines: readonly MaterialLine[], manufacturers: readonly FilamentManufacturer[], types: readonly MaterialType[]): FilamentCardLine[] {
  const lineById = new Map(lines.map(item => [item.id, item]));
  const makerById = new Map(manufacturers.map(item => [item.id, item]));
  const typeById = new Map(types.map(item => [item.id, item]));
  const groups = new Map<string, FilamentCardLine>();
  for (const variant of variants) {
    const line = variant.material_line_id ? lineById.get(variant.material_line_id) : undefined;
    const maker = line?.manufacturer_id ? makerById.get(line.manufacturer_id) : undefined;
    const type = line?.material_type_id ? typeById.get(line.material_type_id) : undefined;
    const id = maker ? `maker:${maker.id}` : line ? `line:${line.id}` : 'unassigned';
    let group = groups.get(id);
    if (!group) { group = { id, name: maker?.name ?? line?.name ?? 'Без линейки', stock: 0, materials: [] }; groups.set(id, group); }
    group.stock += variant.stock_g;
    group.materials.push({ id: variant.id, name: variant.name, color: variant.color, stock: variant.stock_g, material: type?.name ?? '' });
  }
  return [...groups.values()];
}
