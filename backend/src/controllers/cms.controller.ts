import { Request, Response } from 'express';
import * as cmsService from '../services/cms.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getPublicSiteContent(_req: Request, res: Response): Promise<void> {
  const content = await cmsService.getSiteContent();
  sendSuccess(res, { content });
}

export async function getPublicStoreSettings(_req: Request, res: Response): Promise<void> {
  const settings = await cmsService.getStoreSettings();
  sendSuccess(res, { settings });
}

export async function updateSiteContent(req: Request, res: Response): Promise<void> {
  const content = await cmsService.updateSiteContent(req.body);
  sendSuccess(res, { content }, 200, 'Storefront content updated');
}

export async function updateAnnouncementBar(req: Request, res: Response): Promise<void> {
  const content = await cmsService.updateAnnouncementBar(req.body);
  sendSuccess(res, { content }, 200, 'Announcement bar updated');
}

export async function updateTopBanner(req: Request, res: Response): Promise<void> {
  const content = await cmsService.updateTopBanner(req.body);
  sendSuccess(res, { content }, 200, 'Top campaign banner updated');
}

export async function updateSectionsVisibility(req: Request, res: Response): Promise<void> {
  const content = await cmsService.updateSectionsVisibility(req.body);
  sendSuccess(res, { content }, 200, 'Section visibility updated');
}

export async function createHeroSlide(req: Request, res: Response): Promise<void> {
  const content = await cmsService.addHeroSlide(req.body);
  sendSuccess(res, { content }, 201, 'Hero slide added');
}

export async function updateHeroSlide(req: Request, res: Response): Promise<void> {
  const content = await cmsService.updateHeroSlide(req.params.id, req.body);
  sendSuccess(res, { content }, 200, 'Hero slide updated');
}

export async function deleteHeroSlide(req: Request, res: Response): Promise<void> {
  const content = await cmsService.deleteHeroSlide(req.params.id);
  sendSuccess(res, { content }, 200, 'Hero slide removed');
}

export async function reorderHeroSlides(req: Request, res: Response): Promise<void> {
  const content = await cmsService.reorderHeroSlides(req.body.slideIds);
  sendSuccess(res, { content }, 200, 'Hero slides reordered');
}

export async function updateFeaturedCollection(req: Request, res: Response): Promise<void> {
  const content = await cmsService.updateFeaturedCollection(req.params.id, req.body);
  sendSuccess(res, { content }, 200, 'Featured collection updated');
}

export async function resetCmsContent(req: Request, res: Response): Promise<void> {
  const content = await cmsService.resetSiteContent(req.body.section);
  sendSuccess(res, { content }, 200, 'CMS defaults restored');
}

export async function updateStoreSettings(req: Request, res: Response): Promise<void> {
  const settings = await cmsService.updateStoreSettings(req.body);
  sendSuccess(res, { settings }, 200, 'Showroom settings saved');
}
