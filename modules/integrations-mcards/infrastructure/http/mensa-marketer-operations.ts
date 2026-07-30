import { z } from 'zod';
import {
  assignmentSchema,
  syndicationSchema,
} from '../../domain/distribution-dtos';
import { registerProviderWriteOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;
const emptyRequest = z.object({}).strict();

export const mensaMarketerOperations = {
  createAssignment: registerProviderWriteOperation({
    key: 'marketer.post.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.assignments',
    family: 'marketer',
    method: 'POST',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments',
    capability: 'marketer.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [201],
    requestSchema: z
      .object({
        distributor_uuid: z.uuid(),
        card_assignment_mode: z.string().trim().min(1).max(100).optional(),
      })
      .strict(),
    responseSchema: z.object({ assignment: assignmentSchema }).strict(),
  }),
  updateAssignment: registerProviderWriteOperation({
    key: 'marketer.patch.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.assignments.assignment.uuid',
    family: 'marketer',
    method: 'PATCH',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}',
    capability: 'marketer.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z
      .object({
        card_assignment_mode: z.string().trim().min(1).max(100),
      })
      .strict(),
    responseSchema: z.object({ assignment: assignmentSchema }).strict(),
  }),
  removeAssignment: registerProviderWriteOperation({
    key: 'marketer.delete.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.assignments.assignment.uuid',
    family: 'marketer',
    method: 'DELETE',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}',
    capability: 'marketer.features.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [204],
    requestSchema: emptyRequest,
    responseSchema: z.null(),
  }),
  updateSyndicationSettings: registerProviderWriteOperation({
    key: 'marketer.put.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.settings',
    family: 'marketer',
    method: 'PUT',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/settings',
    capability: 'marketer.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z
      .object({ assignment_mode: z.string().trim().min(1).max(100) })
      .strict(),
    responseSchema: z.object({ syndication: syndicationSchema }).strict(),
  }),
} as const;
