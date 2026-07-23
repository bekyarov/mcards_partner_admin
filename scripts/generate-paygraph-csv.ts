import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cardholders, merchants, transactions } from "../lib/network-builder/fixtures";
import { anonymizePaygraphParticipants } from "../lib/network-builder/paygraph";

const distributorId = "dist-home-depot";
const outputDirectory = join(
  process.cwd(),
  "public",
  "data",
  "paygraph",
  "home-depot-card",
);

const merchantRows = merchants
  .filter((merchant) => merchant.distributorId === distributorId)
  .map((merchant) => [
    merchant.id,
    merchant.name,
    merchant.category,
    merchant.location,
  ]);

const participantRows = anonymizePaygraphParticipants(
  cardholders.filter((cardholder) => cardholder.distributorId === distributorId),
).map((participant) => [
  participant.id,
  participant.alias,
  participant.status,
]);

const transactionRows = transactions
  .filter((transaction) => transaction.distributorId === distributorId)
  .map((transaction) => [
    transaction.id,
    transaction.merchantId,
    transaction.cardholderId,
    transaction.amount,
    transaction.currency,
    transaction.description,
    transaction.createdAt,
  ]);

async function main() {
  await mkdir(outputDirectory, { recursive: true });
  await Promise.all([
    writeCsv(
      join(outputDirectory, "merchants.csv"),
      ["id", "name", "category", "location"],
      merchantRows,
    ),
    writeCsv(
      join(outputDirectory, "users.csv"),
      ["id", "alias", "status"],
      participantRows,
    ),
    writeCsv(
      join(outputDirectory, "transactions.csv"),
      [
        "id",
        "merchant_id",
        "user_id",
        "amount",
        "currency",
        "description",
        "created_at",
      ],
      transactionRows,
    ),
  ]);

  console.log(
    `Generated ${merchantRows.length} merchants, ${participantRows.length} anonymized users, and ${transactionRows.length} transactions in ${outputDirectory}`,
  );
}

async function writeCsv(
  path: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\n");
  await writeFile(path, `${csv}\n`, "utf8");
}

function escapeCsvCell(value: string | number) {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
