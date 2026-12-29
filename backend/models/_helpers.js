const mongoose = require('mongoose');

const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

/**
 * Standard schema options: automatic createdAt/updatedAt and JSON `id` virtual.
 */
function buildSchema(definition, collection, extraOptions = {}) {
  const schema = new Schema(definition, {
    collection,
    timestamps: true,
    ...extraOptions
  });

  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret) => {
      ret.id = String(ret._id);
      delete ret._id;
      return ret;
    }
  });

  schema.set('toObject', {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret) => {
      ret.id = String(ret._id);
      delete ret._id;
      return ret;
    }
  });

  return schema;
}

function refField(ref, required = false) {
  return {
    type: ObjectId,
    ref,
    required,
    default: null
  };
}

module.exports = { mongoose, Schema, ObjectId, buildSchema, refField };
