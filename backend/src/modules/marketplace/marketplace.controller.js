import { v4 as uuidv4 } from 'uuid';
import { dbStore } from '../../services/storage';
import { logAudit } from '../../middleware/audit.middleware';
import {
    findCategoryDefinition,
    getCanonicalCategoryName,
    getAllowedSubcategoriesForCategory,
} from '../categories/roleCategories.defaults';

const resolveEffectiveBusinessCategory = (business, user) => {
    if (!business) return '';
    const isEnt = business.roleType === 'entrepreneur';
    const ctxProfile = isEnt
        ? (user?.applicationContext?.entrepreneurProfile || user?.applicationContext?.businessmanProfile || {})
        : (user?.applicationContext?.businessmanProfile || user?.applicationContext?.entrepreneurProfile || {});
    const raw = business.category || ctxProfile.category || '';
    return raw ? getCanonicalCategoryName(raw) : '';
};

const resolveAuthorizedListingContext = ({
    req,
    businessId,
    category,
    subcategory,
    listingType = 'product',
    existingRecord = null,
}) => {
    const isAdmin = Array.isArray(req.user?.roles) && req.user.roles.includes('admin');
    const ownedBusinesses = (dbStore.collection.businesses || []).filter((b) => b.ownerId === req.user?._id);

    if (isAdmin && !businessId && !existingRecord?.businessId) {
        const canonicalCat = category ? getCanonicalCategoryName(category) : '';
        if (!canonicalCat) {
            return { errorStatus: 400, errorMessage: 'Category is required.' };
        }
        return {
            errorStatus: null,
            business: null,
            resolvedCategory: canonicalCat,
            resolvedSubcategory: String(subcategory || '').trim(),
        };
    }

    const requestedBizId = businessId || existingRecord?.businessId;
    let targetBusiness = null;

    if (requestedBizId) {
        if (isAdmin && existingRecord && requestedBizId === existingRecord.businessId && requestedBizId === 'admin-system') {
            return {
                errorStatus: null,
                business: null,
                resolvedCategory: getCanonicalCategoryName(category || existingRecord.category),
                resolvedSubcategory: subcategory !== undefined ? String(subcategory).trim() : (existingRecord.subcategory || ''),
            };
        }
        targetBusiness = (dbStore.collection.businesses || []).find((b) => b._id === requestedBizId);
        if (!targetBusiness) {
            return { errorStatus: 403, errorMessage: 'Selected business profile was not found.' };
        }
        if (!isAdmin && targetBusiness.ownerId !== req.user?._id) {
            return {
                errorStatus: 403,
                errorMessage: 'Unauthorized: You cannot create or modify listings under another business profile.',
            };
        }
        if (existingRecord && businessId && businessId !== existingRecord.businessId && targetBusiness.ownerId !== req.user?._id && !isAdmin) {
            return {
                errorStatus: 403,
                errorMessage: 'Unauthorized: Cannot reassign listing to another user business profile.',
            };
        }
    } else {
        const approvedOwned = ownedBusinesses.filter((b) => b.verificationStatus === 'approved');
        if (approvedOwned.length === 0) {
            const firstStatus = ownedBusinesses[0]?.verificationStatus;
            return {
                errorStatus: 403,
                errorMessage: ownedBusinesses.length === 0
                    ? 'You have not registered a business yet. Approved business profile required.'
                    : `Only Admin-approved businesses can publish listings (current status: '${firstStatus}').`,
            };
        }
        if (approvedOwned.length > 1) {
            const distinctCats = [...new Set(approvedOwned.map((b) => resolveEffectiveBusinessCategory(b, req.user).toLowerCase()).filter(Boolean))];
            if (category) {
                const reqCanonical = getCanonicalCategoryName(category).toLowerCase();
                const matches = approvedOwned.filter((b) => resolveEffectiveBusinessCategory(b, req.user).toLowerCase() === reqCanonical);
                if (matches.length === 1) {
                    targetBusiness = matches[0];
                } else if (matches.length === 0 && distinctCats.length > 0) {
                    const allowedNames = approvedOwned.map((b) => resolveEffectiveBusinessCategory(b, req.user)).filter(Boolean).join(', ');
                    return {
                        errorStatus: 403,
                        errorMessage: `Unauthorized category manipulation: Selected category "${category}" does not match any of your approved business profiles (${allowedNames}).`,
                    };
                }
            }
            if (!targetBusiness && distinctCats.length > 1) {
                return {
                    errorStatus: 400,
                    errorMessage: 'Multiple approved business profiles found. Please select which Business Profile (businessId) to publish under.',
                };
            }
        }
        if (!targetBusiness) {
            targetBusiness = approvedOwned[0];
        }
    }

    if (!isAdmin && targetBusiness.verificationStatus !== 'approved') {
        return {
            errorStatus: 403,
            errorMessage: `Only Admin-approved businesses can publish listings (current status: '${targetBusiness.verificationStatus}').`,
        };
    }

    const profileCategory = resolveEffectiveBusinessCategory(targetBusiness, req.user);
    const hasSpecificProfileCategory = Boolean(profileCategory && profileCategory.toLowerCase() !== 'general');

    let resolvedCategory = '';
    if (hasSpecificProfileCategory) {
        if (category && String(category).trim()) {
            const requestedCanonical = getCanonicalCategoryName(category);
            if (requestedCanonical.toLowerCase() !== profileCategory.toLowerCase()) {
                return {
                    errorStatus: 403,
                    errorMessage: `Unauthorized category manipulation: This listing must belong to your approved Business Profile category "${profileCategory}" (received "${category}").`,
                };
            }
        }
        resolvedCategory = profileCategory;
    } else {
        resolvedCategory = category
            ? getCanonicalCategoryName(category)
            : (existingRecord?.category ? getCanonicalCategoryName(existingRecord.category) : '');
    }

    if (!resolvedCategory) {
        return { errorStatus: 400, errorMessage: 'Category is required.' };
    }

    const effectiveSubInput = subcategory !== undefined ? String(subcategory || '').trim() : (existingRecord?.subcategory || '');
    let resolvedSubcategory = effectiveSubInput;

    if (effectiveSubInput) {
        const isUnchangedLegacySub = Boolean(existingRecord && existingRecord.subcategory === effectiveSubInput);
        if (!isUnchangedLegacySub) {
            const catDef = findCategoryDefinition(resolvedCategory);
            if (catDef) {
                const allowedSubs = getAllowedSubcategoriesForCategory(resolvedCategory, listingType);
                if (targetBusiness?.subcategory && !allowedSubs.some((s) => s.toLowerCase() === targetBusiness.subcategory.toLowerCase())) {
                    allowedSubs.push(targetBusiness.subcategory);
                }
                const matchedSub = allowedSubs.find((s) => s.toLowerCase() === effectiveSubInput.toLowerCase());
                if (!matchedSub) {
                    return {
                        errorStatus: 400,
                        errorMessage: `Invalid subcategory "${effectiveSubInput}" for category "${resolvedCategory}". Allowed subcategories/types include: ${allowedSubs.slice(0, 8).join(', ')}.`,
                    };
                }
                resolvedSubcategory = matchedSub;
            }
        }
    }

    return {
        errorStatus: null,
        business: targetBusiness,
        resolvedCategory,
        resolvedSubcategory,
    };
};
// Helper to sanitize public product view (Strict Seller Privacy)
const sanitizeProductForPublic = (p) => {
    return {
        _id: p._id,
        title: p.title,
        slug: p.slug,
        description: p.description,
        category: p.category,
        subcategory: p.subcategory || '',
        price: p.price,
        discountPrice: p.discountPrice,
        priceType: p.priceType || 'fixed', // 'fixed' | 'range' | 'rfq'
        minPrice: p.minPrice,
        maxPrice: p.maxPrice,
        stock: p.stock,
        minOrderQty: p.minOrderQty || 1,
        unit: p.unit || 'Units',
        brand: p.brand || '',
        availability: p.availability || 'in_stock',
        deliveryLocations: p.deliveryLocations || '',
        additionalInfo: p.additionalInfo || '',
        variants: p.variants || [],
        specifications: p.specifications || [],
        images: p.images || [],
        isFeatured: p.isFeatured || false,
        rating: p.rating || 4.8,
        reviewsCount: p.reviewsCount || 12,
        createdAt: p.createdAt,
        // STRICT SELLER PRIVACY: owner name, company name, phone, email, address, ownerId OMITTED!
    };
};
const sanitizeServiceForPublic = (s) => {
    return {
        _id: s._id,
        name: s.name || s.title,
        title: s.title || s.name,
        description: s.description,
        category: s.category,
        subcategory: s.subcategory || '',
        pricingType: s.pricingType || 'fixed', // 'fixed' | 'starting_from' | 'range' | 'rfq'
        price: s.price,
        minPrice: s.minPrice,
        maxPrice: s.maxPrice,
        serviceArea: s.serviceArea || s.locations || 'All Locations',
        locations: s.locations || s.serviceArea || 'All Locations',
        coveragePincodes: s.coveragePincodes || '',
        estimatedCompletionTime: s.estimatedCompletionTime || '3-5 business days',
        availability: s.availability || 'available',
        additionalInfo: s.additionalInfo || '',
        specifications: s.specifications || [],
        availabilitySchedule: s.availabilitySchedule,
        images: s.images || [],
        createdAt: s.createdAt,
        // STRICT SELLER PRIVACY: owner name, company name, phone, email, address, ownerId OMITTED!
    };
};
// 1. PRODUCTS
export const getPublicProducts = async (req, res) => {
    try {
        const { category, subcategory, search, minPrice, maxPrice, sort, featured } = req.query;
        let products = dbStore.collection.products.filter((p) => p.status === 'approved');
        if (category && category !== 'all') {
            const targetCat = getCanonicalCategoryName(category).toLowerCase();
            products = products.filter((p) => getCanonicalCategoryName(p.category || '').toLowerCase() === targetCat);
        }
        if (subcategory && subcategory !== 'all') {
            const targetSub = String(subcategory).trim().toLowerCase();
            products = products.filter((p) => (p.subcategory || '').toLowerCase() === targetSub);
        }
        if (featured === 'true') {
            products = products.filter((p) => p.isFeatured);
        }
        if (search) {
            const q = search.toLowerCase();
            products = products.filter((p) =>
                (p.title || '').toLowerCase().includes(q) ||
                (p.description || '').toLowerCase().includes(q) ||
                (p.category || '').toLowerCase().includes(q) ||
                (p.subcategory || '').toLowerCase().includes(q) ||
                (p.brand || '').toLowerCase().includes(q)
            );
        }
        if (minPrice) {
            products = products.filter((p) => p.price >= parseFloat(minPrice));
        }
        if (maxPrice) {
            products = products.filter((p) => p.price <= parseFloat(maxPrice));
        }
        if (sort === 'price_asc') {
            products.sort((a, b) => a.price - b.price);
        }
        else if (sort === 'price_desc') {
            products.sort((a, b) => b.price - a.price);
        }
        else {
            // Newest first
            products.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        const sanitized = products.map(sanitizeProductForPublic);
        return res.json({ success: true, count: sanitized.length, data: sanitized });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getProductById = async (req, res) => {
    try {
        const product = dbStore.collection.products.find((p) => p._id === req.params.id);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found.' });
        }
        return res.json({ success: true, product: sanitizeProductForPublic(product) });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const createProduct = async (req, res) => {
    try {
        const {
            businessId,
            title,
            description,
            category,
            subcategory,
            price,
            discountPrice,
            priceType = 'fixed',
            minPrice,
            maxPrice,
            stock,
            minOrderQty = 1,
            unit = 'Units',
            brand,
            availability = 'in_stock',
            deliveryLocations,
            additionalInfo,
            variants,
            specifications,
            images,
        } = req.body;

        const validation = resolveAuthorizedListingContext({
            req,
            businessId,
            category,
            subcategory,
            listingType: 'product',
        });
        if (validation.errorStatus) {
            return res.status(validation.errorStatus).json({ success: false, message: validation.errorMessage });
        }

        const { business, resolvedCategory, resolvedSubcategory } = validation;
        if (!title) {
            return res.status(400).json({ success: false, message: 'Product title is required.' });
        }
        const parsedPrice = price ? parseFloat(price) : (minPrice ? parseFloat(minPrice) : 0);
        const newProduct = {
            _id: uuidv4(),
            businessId: business ? business._id : 'admin-system',
            roleType: business ? business.roleType : 'businessman',
            title,
            slug: title.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]+/g, ''),
            description: description || '',
            category: resolvedCategory,
            subcategory: resolvedSubcategory || '',
            price: parsedPrice,
            discountPrice: discountPrice ? parseFloat(discountPrice) : undefined,
            priceType: priceType || 'fixed',
            minPrice: minPrice ? parseFloat(minPrice) : undefined,
            maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
            stock: parseInt(stock || '10', 10),
            minOrderQty: parseInt(minOrderQty || '1', 10),
            unit: unit || 'Units',
            brand: brand || '',
            availability: availability || 'in_stock',
            deliveryLocations: deliveryLocations || '',
            additionalInfo: additionalInfo || '',
            variants: variants || [],
            specifications: specifications || [],
            images: images && images.length > 0 ? images : ['https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80'],
            status: 'approved', // Auto-approved for verified businesses
            isFeatured: false,
            rating: 5.0,
            reviewsCount: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        dbStore.collection.products.push(newProduct);
        dbStore.save();
        logAudit(req.user._id, req.user.fullName, req.user.roles[0], 'CREATE_PRODUCT', 'Product', newProduct._id, `Created product "${title}"`);
        return res.status(201).json({ success: true, message: 'Product published successfully!', product: newProduct });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getBusinessProducts = async (req, res) => {
    try {
        const { businessId, status } = req.query;
        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (myBizIds.length === 0 && !req.user.roles.includes('admin')) {
            return res.json({ success: true, data: [] });
        }
        let products = dbStore.collection.products.filter((p) =>
            businessId ? p.businessId === businessId : myBizIds.includes(p.businessId)
        );
        if (status && status !== 'all') {
            products = products.filter((p) => p.status === status);
        }
        return res.json({ success: true, data: products });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const updateProduct = async (req, res) => {
    try {
        const product = dbStore.collection.products.find((p) => p._id === req.params.id);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found.' });
        }
        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (!req.user.roles.includes('admin') && !myBizIds.includes(product.businessId)) {
            return res.status(403).json({ success: false, message: 'Not authorized to modify this product.' });
        }

        const validation = resolveAuthorizedListingContext({
            req,
            businessId: req.body?.businessId || product.businessId,
            category: req.body?.category !== undefined ? req.body.category : product.category,
            subcategory: req.body?.subcategory !== undefined ? req.body.subcategory : product.subcategory,
            listingType: 'product',
            existingRecord: product,
        });
        if (validation.errorStatus) {
            return res.status(validation.errorStatus).json({ success: false, message: validation.errorMessage });
        }

        const { business, resolvedCategory, resolvedSubcategory } = validation;
        const allowedFields = [
            'title', 'description', 'price', 'discountPrice', 'priceType', 'minPrice', 'maxPrice',
            'stock', 'minOrderQty', 'unit', 'brand', 'availability', 'deliveryLocations',
            'additionalInfo', 'variants', 'specifications', 'images',
        ];
        for (const key of allowedFields) {
            if (req.body?.[key] !== undefined) {
                product[key] = req.body[key];
            }
        }
        if (business) {
            product.businessId = business._id;
            product.roleType = business.roleType || product.roleType;
        }
        product.category = resolvedCategory;
        product.subcategory = resolvedSubcategory;
        product.updatedAt = new Date().toISOString();
        dbStore.save();
        return res.json({ success: true, message: 'Product updated successfully.', product });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const deleteProduct = async (req, res) => {
    try {
        const index = dbStore.collection.products.findIndex((p) => p._id === req.params.id);
        if (index === -1) {
            return res.status(404).json({ success: false, message: 'Product not found.' });
        }
        const product = dbStore.collection.products[index];
        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (!req.user.roles.includes('admin') && !myBizIds.includes(product.businessId)) {
            return res.status(403).json({ success: false, message: 'Not authorized to delete this product.' });
        }
        dbStore.collection.products.splice(index, 1);
        dbStore.save();
        return res.json({ success: true, message: 'Product deleted.' });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
// 2. SERVICES
export const getPublicServices = async (req, res) => {
    try {
        const { category, subcategory, search, sort } = req.query;
        let services = dbStore.collection.services.filter((s) => s.status === 'approved');
        if (category && category !== 'all') {
            const targetCat = getCanonicalCategoryName(category).toLowerCase();
            services = services.filter((s) => getCanonicalCategoryName(s.category || '').toLowerCase() === targetCat);
        }
        if (subcategory && subcategory !== 'all') {
            const targetSub = String(subcategory).trim().toLowerCase();
            services = services.filter((s) => (s.subcategory || '').toLowerCase() === targetSub);
        }
        if (search) {
            const q = search.toLowerCase();
            services = services.filter((s) =>
                (s.title || s.name || '').toLowerCase().includes(q) ||
                (s.description || '').toLowerCase().includes(q) ||
                (s.category || '').toLowerCase().includes(q) ||
                (s.subcategory || '').toLowerCase().includes(q)
            );
        }
        if (sort === 'price_asc') {
            services.sort((a, b) => (a.price || 0) - (b.price || 0));
        } else if (sort === 'price_desc') {
            services.sort((a, b) => (b.price || 0) - (a.price || 0));
        } else {
            services.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        return res.json({ success: true, count: services.length, data: services.map(sanitizeServiceForPublic) });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getBusinessServices = async (req, res) => {
    try {
        const { businessId, status } = req.query;
        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (myBizIds.length === 0 && !req.user.roles.includes('admin')) {
            return res.json({ success: true, data: [] });
        }
        let services = dbStore.collection.services.filter((s) =>
            businessId ? s.businessId === businessId : myBizIds.includes(s.businessId)
        );
        if (status && status !== 'all') {
            services = services.filter((s) => s.status === status);
        }
        return res.json({ success: true, data: services, services });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const createService = async (req, res) => {
    try {
        const {
            businessId,
            title,
            name,
            description,
            category,
            subcategory,
            pricingType = 'fixed',
            price,
            minPrice,
            maxPrice,
            serviceArea,
            locations,
            coveragePincodes,
            estimatedCompletionTime,
            availability = 'available',
            additionalInfo,
            specifications,
            availabilitySchedule,
            images,
        } = req.body;

        const validation = resolveAuthorizedListingContext({
            req,
            businessId,
            category,
            subcategory,
            listingType: 'service',
        });
        if (validation.errorStatus) {
            return res.status(validation.errorStatus).json({ success: false, message: validation.errorMessage });
        }

        const { business, resolvedCategory, resolvedSubcategory } = validation;
        const serviceName = title || name;
        if (!serviceName) {
            return res.status(400).json({ success: false, message: 'Service name is required.' });
        }
        const newService = {
            _id: uuidv4(),
            businessId: business ? business._id : 'admin-system',
            roleType: business ? business.roleType : 'businessman',
            title: serviceName,
            name: serviceName,
            description: description || '',
            category: resolvedCategory,
            subcategory: resolvedSubcategory || '',
            pricingType: pricingType || 'fixed',
            price: price ? parseFloat(price) : (minPrice ? parseFloat(minPrice) : undefined),
            minPrice: minPrice ? parseFloat(minPrice) : undefined,
            maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
            serviceArea: serviceArea || locations || 'All Locations',
            locations: locations || serviceArea || 'All Locations',
            coveragePincodes: coveragePincodes || '',
            estimatedCompletionTime: estimatedCompletionTime || '3-5 business days',
            availability: availability || 'available',
            additionalInfo: additionalInfo || '',
            specifications: specifications || [],
            availabilitySchedule: availabilitySchedule || 'Mon - Fri, 9am - 6pm',
            images: images && images.length > 0 ? images : ['https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80'],
            status: 'approved',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        dbStore.collection.services.push(newService);
        dbStore.save();
        return res.status(201).json({ success: true, message: 'Service published!', service: newService });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Toggle Listing Status (Activate / Deactivate) for Product or Service
export const toggleListingStatus = async (req, res) => {
    try {
        const { type, id } = req.params; // type: 'products' | 'services'
        const { status } = req.body; // 'approved' (active) | 'inactive'

        const collection = type === 'services' ? dbStore.collection.services : dbStore.collection.products;
        const item = collection.find((i) => i._id === id);
        if (!item) {
            return res.status(404).json({ success: false, message: 'Listing not found.' });
        }

        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (!req.user.roles.includes('admin') && !myBizIds.includes(item.businessId)) {
            return res.status(403).json({ success: false, message: 'Not authorized.' });
        }

        item.status = status || (item.status === 'approved' ? 'inactive' : 'approved');
        item.updatedAt = new Date().toISOString();
        dbStore.save();

        return res.json({ success: true, message: `Listing status updated to ${item.status}.`, status: item.status, item });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Admin Listing Review (Approve / Reject)
export const adminReviewListing = async (req, res) => {
    try {
        const { type, id } = req.params;
        const { status, rejectionReason } = req.body; // status: 'approved' | 'rejected'

        const collection = type === 'services' ? dbStore.collection.services : dbStore.collection.products;
        const item = collection.find((i) => i._id === id);
        if (!item) {
            return res.status(404).json({ success: false, message: 'Listing not found.' });
        }

        item.status = status || 'approved';
        if (rejectionReason) item.rejectionReason = rejectionReason;
        item.updatedAt = new Date().toISOString();
        dbStore.save();

        logAudit(
            req.user._id,
            req.user.fullName,
            'admin',
            'MARKETPLACE_LISTING_REVIEWED',
            type === 'services' ? 'Service' : 'Product',
            id,
            `Admin ${status} listing "${item.title || item.name}"`
        );

        return res.json({ success: true, message: `Listing has been ${status}.`, item });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const updateService = async (req, res) => {
    try {
        const service = dbStore.collection.services.find((s) => s._id === req.params.id);
        if (!service) {
            return res.status(404).json({ success: false, message: 'Service not found.' });
        }
        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (!req.user.roles.includes('admin') && !myBizIds.includes(service.businessId)) {
            return res.status(403).json({ success: false, message: 'Not authorized to modify this service.' });
        }

        const validation = resolveAuthorizedListingContext({
            req,
            businessId: req.body?.businessId || service.businessId,
            category: req.body?.category !== undefined ? req.body.category : service.category,
            subcategory: req.body?.subcategory !== undefined ? req.body.subcategory : service.subcategory,
            listingType: 'service',
            existingRecord: service,
        });
        if (validation.errorStatus) {
            return res.status(validation.errorStatus).json({ success: false, message: validation.errorMessage });
        }

        const { business, resolvedCategory, resolvedSubcategory } = validation;
        const allowedFields = [
            'title', 'name', 'description', 'pricingType', 'price', 'minPrice', 'maxPrice',
            'serviceArea', 'locations', 'coveragePincodes', 'estimatedCompletionTime',
            'availability', 'additionalInfo', 'specifications', 'availabilitySchedule', 'images',
        ];
        for (const key of allowedFields) {
            if (req.body?.[key] !== undefined) {
                service[key] = req.body[key];
            }
        }
        if (business) {
            service.businessId = business._id;
            service.roleType = business.roleType || service.roleType;
        }
        service.category = resolvedCategory;
        service.subcategory = resolvedSubcategory;
        service.updatedAt = new Date().toISOString();
        dbStore.save();
        return res.json({ success: true, message: 'Service updated successfully.', service });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const deleteService = async (req, res) => {
    try {
        const index = dbStore.collection.services.findIndex((s) => s._id === req.params.id);
        if (index === -1) {
            return res.status(404).json({ success: false, message: 'Service not found.' });
        }
        const service = dbStore.collection.services[index];
        const myBizIds = dbStore.collection.businesses.filter(b => b.ownerId === req.user._id).map(b => b._id);
        if (!req.user.roles.includes('admin') && !myBizIds.includes(service.businessId)) {
            return res.status(403).json({ success: false, message: 'Not authorized to delete this service.' });
        }
        dbStore.collection.services.splice(index, 1);
        dbStore.save();
        return res.json({ success: true, message: 'Service deleted.' });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
// 3. CART & CHECKOUT
export const getCart = async (req, res) => {
    try {
        let cart = dbStore.collection.carts.find((c) => c.userId === req.user._id);
        if (!cart) {
            cart = { _id: `cart-${req.user._id}`, userId: req.user._id, items: [] };
            dbStore.collection.carts.push(cart);
            dbStore.save();
        } else if (!cart._id) {
            cart._id = `cart-${req.user._id}`;
            dbStore.save();
        }
        const subtotal = cart.items.reduce((acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 1), 0);
        const tax = Math.round(subtotal * 0.08 * 100) / 100;
        const shipping = subtotal > 500 || subtotal === 0 ? 0 : 50;
        const total = Math.round((subtotal + tax + shipping) * 100) / 100;
        return res.json({
            success: true,
            cart: {
                items: cart.items,
                subtotal,
                tax,
                shipping,
                total,
            },
        });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const addToCart = async (req, res) => {
    try {
        const { productId, quantity = 1, variant } = req.body;
        const product = dbStore.collection.products.find((p) => p._id === productId);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found.' });
        }
        let cart = dbStore.collection.carts.find((c) => c.userId === req.user._id);
        if (!cart) {
            cart = { _id: `cart-${req.user._id}`, userId: req.user._id, items: [] };
            dbStore.collection.carts.push(cart);
        } else if (!cart._id) {
            cart._id = `cart-${req.user._id}`;
        }
        const qty = Math.max(1, Number(quantity) || 1);
        const existingIndex = cart.items.findIndex((item) => item.productId === productId && item.variant === variant);
        if (existingIndex > -1) {
            cart.items[existingIndex].quantity += qty;
        }
        else {
            cart.items.push({
                productId: product._id,
                businessId: product.businessId,
                title: product.title,
                price: Number(product.discountPrice || product.price || product.minPrice || 0),
                image: (product.images && product.images[0]) || '',
                quantity: qty,
                variant,
            });
        }
        dbStore.save();
        return res.json({ success: true, message: 'Item added to cart.', cart });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const updateCartItem = async (req, res) => {
    try {
        const { productId, quantity } = req.body;
        let cart = dbStore.collection.carts.find((c) => c.userId === req.user._id);
        if (!cart) {
            return res.status(404).json({ success: false, message: 'Cart is empty.' });
        }
        if (quantity <= 0) {
            cart.items = cart.items.filter((item) => item.productId !== productId);
        }
        else {
            const item = cart.items.find((item) => item.productId === productId);
            if (item)
                item.quantity = quantity;
        }
        dbStore.save();
        return res.json({ success: true, message: 'Cart updated.', cart });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const removeFromCart = async (req, res) => {
    try {
        const { productId } = req.params;
        let cart = dbStore.collection.carts.find((c) => c.userId === req.user._id);
        if (cart) {
            cart.items = cart.items.filter((item) => item.productId !== productId);
            dbStore.save();
        }
        return res.json({ success: true, message: 'Item removed from cart.' });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
// 4. ORDERS & CHECKOUT
export const createOrder = async (req, res) => {
    try {
        const { shippingAddress, paymentMethod = 'credit_card', idempotencyKey } = req.body;
        // Idempotency guard: prevent duplicate orders
        if (idempotencyKey) {
            const existingPayment = dbStore.collection.payments.find((p) => p.idempotencyKey === idempotencyKey);
            if (existingPayment) {
                const order = dbStore.collection.orders.find((o) => o._id === existingPayment.orderId);
                return res.json({ success: true, message: 'Order retrieved (idempotent)', order });
            }
        }
        let cart = dbStore.collection.carts.find((c) => c.userId === req.user._id);
        if (!cart || cart.items.length === 0) {
            return res.status(400).json({ success: false, message: 'Cart is empty. Cannot checkout.' });
        }
        const subtotal = cart.items.reduce((acc, item) => acc + item.price * item.quantity, 0);
        const taxAmount = Math.round(subtotal * 0.08 * 100) / 100;
        const shippingFee = subtotal > 500 ? 0 : 50;
        const totalAmount = Math.round((subtotal + taxAmount + shippingFee) * 100) / 100;
        const orderNumber = `BH-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;
        const now = new Date().toISOString();
        const newOrder = {
            _id: uuidv4(),
            orderNumber,
            sourceType: 'marketplace',
            userId: req.user._id,
            customerName: req.user.fullName,
            customerEmail: req.user.email,
            customerMobile: req.user.mobile || '',
            items: cart.items.map((i) => ({
                ...i,
                subtotal: Math.round(i.price * i.quantity * 100) / 100,
            })),
            shippingAddress,
            deliveryAddress: shippingAddress,
            subtotal,
            acceptedQuotationAmount: subtotal,
            taxAmount,
            shippingFee,
            deliveryCharges: shippingFee,
            deliveryChargePaymentRequired: false,
            deliveryChargePaymentStatus: shippingFee > 0 ? 'paid' : 'not_required',
            deliveryChargeHistory: [],
            totalAmount,
            orderStatus: 'confirmed',
            paymentStatus: 'paid',
            paymentMethod,
            deliveryResponsibility: null,
            deliveryAssignmentStatus: 'PENDING',
            assignedBusinessProfileId: cart.items[0]?.businessId || null,
            assignedDeliveryPersonId: null,
            courierName: '',
            trackingNumber: '',
            deliveryStatus: 'PENDING_ADMIN_ASSIGNMENT',
            deliveryStatusHistory: [
                {
                    status: 'PENDING_ADMIN_ASSIGNMENT',
                    timestamp: now,
                    actorId: req.user._id,
                    actorName: req.user.fullName,
                    actorRole: req.user.roles?.[0] || 'customer',
                    note: `Marketplace Order #${orderNumber} placed and queued for Admin delivery assignment.`,
                },
            ],
            createdAt: now,
            updatedAt: now,
        };
        dbStore.collection.orders.unshift(newOrder);
        // Save payment record
        const newPayment = {
            _id: uuidv4(),
            orderId: newOrder._id,
            userId: req.user._id,
            amount: totalAmount,
            currency: 'INR',
            provider: paymentMethod,
            transactionId: `TXN-${uuidv4().slice(0, 8).toUpperCase()}`,
            idempotencyKey: idempotencyKey || uuidv4(),
            status: 'paid',
            createdAt: new Date().toISOString(),
        };
        dbStore.collection.payments.push(newPayment);
        // Deduct stock
        for (const item of cart.items) {
            const prod = dbStore.collection.products.find((p) => p._id === item.productId);
            if (prod && prod.stock >= item.quantity) {
                prod.stock -= item.quantity;
            }
        }
        // Clear cart
        cart.items = [];
        // Notification to user
        dbStore.collection.notifications.push({
            _id: uuidv4(),
            userId: req.user._id,
            title: 'Order Confirmed!',
            message: `Your order #${orderNumber} has been received and confirmed.`,
            type: 'success',
            link: '/dashboard/student/orders',
            isRead: false,
            createdAt: new Date().toISOString(),
        });
        dbStore.save();
        logAudit(req.user._id, req.user.fullName, req.user.roles[0], 'ORDER_PLACED', 'Order', newOrder._id, `Placed order #${orderNumber} for ₹${totalAmount}`);
        return res.status(201).json({
            success: true,
            message: 'Order placed and payment processed successfully!',
            order: newOrder,
        });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getMyOrders = async (req, res) => {
    try {
        const orders = dbStore.collection.orders.filter((o) => o.userId === req.user._id);
        return res.json({ success: true, data: orders });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const getBusinessOrders = async (req, res) => {
    try {
        const business = dbStore.collection.businesses.find((b) => b.ownerId === req.user._id);
        if (!business) {
            return res.json({ success: true, data: [] });
        }
        // Filter orders containing items for this business
        const orders = dbStore.collection.orders.filter((o) => o.items.some((item) => item.businessId === business._id));
        return res.json({ success: true, data: orders });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
export const updateOrderStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { orderStatus, deliveryResponsibility } = req.body;
        if (deliveryResponsibility !== undefined && !req.user.roles?.includes('admin')) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: Only Admin can assign or modify delivery responsibility.',
            });
        }
        const order = dbStore.collection.orders.find((o) => o._id === id);
        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found.' });
        }
        const myBizIds = dbStore.collection.businesses.filter((b) => b.ownerId === req.user._id).map((b) => b._id);
        const isAssignedBiz = order.assignedBusinessProfileId && myBizIds.includes(order.assignedBusinessProfileId);
        if (!req.user.roles?.includes('admin') && !isAssignedBiz) {
            return res.status(403).json({ success: false, message: 'Not authorized to update this order status.' });
        }
        order.orderStatus = orderStatus;
        order.updatedAt = new Date().toISOString();
        // Notify user of order update
        dbStore.collection.notifications.push({
            _id: uuidv4(),
            userId: order.userId,
            title: `Order Status Update: #${order.orderNumber}`,
            message: `Your order #${order.orderNumber} is now marked as ${orderStatus}.`,
            type: 'info',
            link: '/dashboard/student/orders',
            isRead: false,
            createdAt: new Date().toISOString(),
        });
        dbStore.save();
        return res.json({ success: true, message: `Order updated to ${orderStatus}.`, order });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
// 5. ALL ORDERS (Admin)
export const getAllOrders = async (req, res) => {
    try {
        return res.json({ success: true, data: dbStore.collection.orders });
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
