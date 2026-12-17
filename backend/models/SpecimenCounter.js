import mongoose from "mongoose";

const specimenCounterSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true
        },
        sequence: {
            type: Number,
            required: true,
            default: 0,
            min: 0
        }
    },
    { timestamps: true }
);

const SpecimenCounter = mongoose.model("SpecimenCounter", specimenCounterSchema);

export default SpecimenCounter;
