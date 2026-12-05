import mongoose from "mongoose";
const schema=new mongoose.Schema({
 _id:{type:String,match:/^\d{4}-(0[1-9]|1[0-2])$/,required:true},
 amount:{type:Number,required:true,min:1,max:1000000000}
},{timestamps:true,versionKey:false});
export default mongoose.models.SalesTarget||mongoose.model("SalesTarget",schema);
