import {
  appConfigs,
  applications,
  auditEvents,
  cardholders,
  cards,
  distributors,
  featureCatalog,
  invitations,
  merchants,
  network,
  transactions,
} from "./fixtures";
import { createPrototypeDistributor } from "./prototype-created-distributors";
import { anonymizePaygraphParticipants } from "./paygraph";

export function getNetwork() {
  return network;
}

export function getDistributors() {
  return distributors;
}

export function getDistributorBySlug(slug: string) {
  return distributors.find((distributor) => distributor.slug === slug) ?? createPrototypeDistributor({ slug }).distributor;
}

export function getCardForDistributor(distributorId: string) {
  const card = cards.find((item) => item.distributorId === distributorId);
  if (card) return card;

  const localSlug = getLocalSlug(distributorId);
  return localSlug ? createPrototypeDistributor({ slug: localSlug }).state.card : undefined;
}

export function getAppConfigForDistributor(distributorId: string) {
  const appConfig = appConfigs.find((config) => config.distributorId === distributorId);
  if (appConfig) return appConfig;

  const localSlug = getLocalSlug(distributorId);
  return localSlug ? createPrototypeDistributor({ slug: localSlug }).state.appConfig : undefined;
}

export function getFeaturesForDistributor() {
  return featureCatalog;
}

export function getApplications() {
  return applications;
}

export function getApplicationById(id: string) {
  return applications.find((application) => application.id === id);
}

export function getCardholders() {
  return cardholders;
}

export function getTransactions() {
  return transactions;
}

export function getMerchants() {
  return merchants;
}

export function getPaygraphParticipants() {
  return anonymizePaygraphParticipants(cardholders);
}

export function getInvitationForDistributor(distributorId: string) {
  return invitations.find((invitation) => invitation.distributorId === distributorId);
}

export function getInvitationByToken(token: string) {
  return invitations.find((invitation) => invitation.token === token);
}

export function getCardholdersForDistributor(distributorId: string) {
  return cardholders.filter((cardholder) => cardholder.distributorId === distributorId);
}

export function getTransactionsForDistributor(distributorId: string) {
  return transactions.filter((transaction) => transaction.distributorId === distributorId);
}

export function getAuditEvents() {
  return auditEvents;
}

export function getPrototypeStateForDistributor(distributorId: string) {
  const card = getCardForDistributor(distributorId);
  const appConfig = getAppConfigForDistributor(distributorId);

  if (!card || !appConfig) return undefined;

  return {
    card,
    appConfig,
    features: getFeaturesForDistributor(),
  };
}

function getLocalSlug(distributorId: string) {
  return distributorId.startsWith("local-") ? distributorId.slice("local-".length) : undefined;
}
