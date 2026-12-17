// The sample records, checked (scripts/records.ts). Read once per build.
import { loadRecords } from '../../scripts/records.ts';

export default function () {
  return loadRecords();
}
