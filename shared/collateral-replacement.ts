import { z } from "zod";

const address = z.object({
  address1: z.string(), address2: z.string(), city: z.string(), county: z.string(), state: z.string(), zip: z.string(),
});
export const replacementSchema = z.object({
  property: address.extend({
    parcel: z.string().optional(), monthlyPropertyTaxes: z.string(), monthlyInsurance: z.string(),
    collateralOwnerId: z.string(), collateralOwnerIds: z.array(z.string()),
  }).strict(),
  evaluation: address.extend({
    estimatedValue: z.string(), evaluationDate: z.string(), appraisalType: z.string(), landValue: z.string(),
    otherImprovementsValue: z.string(), reportedValueTotal: z.string(), appraiser: z.string(), appraiserCode: z.string().optional(),
  }).strict(),
}).strict();
export type Replacement = z.infer<typeof replacementSchema>;

export const emptyEvaluation = {
  address1: "", address2: "", city: "", county: "", state: "", zip: "",
  estimatedValue: "", evaluationDate: "", appraisalType: "", landValue: "", otherImprovementsValue: "",
  reportedValueTotal: "", appraiser: "", appraiserCode: "",
};

export function replacementSections(id: string, { property, evaluation }: Replacement) {
  return {
    "subject-property": property,
    "evaluation-1": evaluation,
    "evaluation-2": { ...emptyEvaluation },
    "appraisal-split": false,
    [`storage:loan-subject-property:${id}`]: JSON.stringify(property),
  };
}
