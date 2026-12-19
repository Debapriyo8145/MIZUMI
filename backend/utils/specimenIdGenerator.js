import SpecimenCounter from "../models/SpecimenCounter.js";

const PREFIX = "MPS";
const SEQUENCE_WIDTH = 6;

export async function generateSpecimenId() {
    const counter = await SpecimenCounter.findOneAndUpdate(
        { key: "premium-specimens" },
        { $inc: { sequence: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return `${PREFIX}-${String(counter.sequence).padStart(SEQUENCE_WIDTH, "0")}`;
}
