import { f1PhotosResponse, mealPhotoUrlResponse } from "@htcoaching/contracts";
import { auditContext, ownedF1Customer } from "../../services/f1Customers.service.js";
import { deleteF1Photo, listF1Photos, openF1Photo, saveF1Photo } from "../../services/f1Photos.service.js";
import { respond } from "./respond.js";

const owned = req => ownedF1Customer(req.params.id, req.coach.id);
const change = (req, customer) => ({ customer, actor: req.coach, context: auditContext(req), view: req.params.view });

export const listPhotos = respond(f1PhotosResponse, async req => listF1Photos(await owned(req)));

export const savePhoto = respond(f1PhotosResponse, async req => {
  const customer = await owned(req);
  await saveF1Photo({ ...change(req, customer), buffer: req.photo });
  return listF1Photos(customer);
});

export const deletePhoto = respond(f1PhotosResponse, async req => {
  const customer = await owned(req);
  await deleteF1Photo(change(req, customer));
  return listF1Photos(customer);
});

export const readPhoto = respond(mealPhotoUrlResponse, async req => openF1Photo(change(req, await owned(req))));
