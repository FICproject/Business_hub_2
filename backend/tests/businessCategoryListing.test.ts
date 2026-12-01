import assert from 'assert';
import { dbStore } from '../src/services/storage';
import { requireApprovedBusiness } from '../src/middleware/auth.middleware';
import { getMyBusiness } from '../src/modules/business/business.controller';
import {
  BUSINESSMAN_CATEGORIES,
  ENTREPRENEUR_CATEGORIES,
  ALL_ROLE_CATEGORIES,
  getAllowedSubcategoriesForCategory,
} from '../src/modules/categories/roleCategories.defaults';
import { getAllCategories } from '../src/modules/categories/categories.controller';
import {
  createProduct,
  updateProduct,
  createService,
  updateService,
  getPublicProducts,
  getPublicServices,
} from '../src/modules/marketplace/marketplace.controller';

function makeMockRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data: any) => {
    res.body = data;
    return res;
  };
  return res;
}

export async function runBusinessCategoryListingTests() {
  console.log('\n▶ Test 17: Business Category-Driven Product & Service Forms, Validation & Marketplace Filtering');

  // 1. Validate complete taxonomy metadata across ALL Businessman & Entrepreneur categories
  assert.strictEqual(BUSINESSMAN_CATEGORIES.length, 12);
  assert.strictEqual(ENTREPRENEUR_CATEGORIES.length, 12);
  for (const cat of ALL_ROLE_CATEGORIES) {
    assert(Array.isArray(cat.subcategories) && cat.subcategories.length > 0, `${cat.name} needs subcategories`);
    assert(Array.isArray(cat.productExamples) && cat.productExamples.length > 0, `${cat.name} needs productExamples`);
    assert(Array.isArray(cat.serviceExamples) && cat.serviceExamples.length > 0, `${cat.name} needs serviceExamples`);
    assert(cat.productPlaceholders?.title, `${cat.name} needs product title placeholder`);
    assert(cat.servicePlaceholders?.name, `${cat.name} needs service name placeholder`);
  }

  // Ensure IT & Technology strictly has IT examples and ZERO Construction examples
  const itCat = BUSINESSMAN_CATEGORIES.find((c) => c.name === 'IT & Technology');
  assert(itCat, 'IT & Technology category must exist');
  assert(itCat.productExamples.includes('Laptops'));
  assert(itCat.productExamples.includes('Networking Equipment'));
  assert(itCat.serviceExamples.includes('Web Development'));
  assert(itCat.serviceExamples.includes('Cloud Services'));
  assert(!JSON.stringify(itCat).toLowerCase().includes('tmt steel'));
  assert(!JSON.stringify(itCat).toLowerCase().includes('cement'));

  // Verify /api/categories returns enriched categories
  const catRes = makeMockRes();
  await getAllCategories({ query: {} } as any, catRes);
  assert.strictEqual(catRes.statusCode, 200);
  assert.strictEqual(catRes.body.businessmanCategories.length, 12);
  assert.strictEqual(catRes.body.entrepreneurCategories.length, 12);
  console.log('  ✓ Verified all 24 Businessman & Entrepreneur category taxonomies and placeholders');

  // Preserve original store arrays
  const origBusinesses = [...(dbStore.collection.businesses || [])];
  const origProducts = [...(dbStore.collection.products || [])];
  const origServices = [...(dbStore.collection.services || [])];

  try {
    dbStore.collection.businesses = [];
    dbStore.collection.products = [];
    dbStore.collection.services = [];

    const makeApprovedOwnerAndBiz = (
      idx: number,
      category: string,
      subcategory: string,
      roleType = 'businessman',
      verificationStatus = 'approved'
    ) => {
      const user = {
        _id: `cat-owner-${idx}`,
        fullName: `Owner ${idx}`,
        email: `owner${idx}@bizhub.test`,
        mobile: `+9198000000${idx}`,
        roles: [roleType],
        verificationStatus,
      };
      const biz = {
        _id: `cat-biz-${idx}`,
        ownerId: user._id,
        roleType,
        businessName: `${category} Enterprise ${idx}`,
        category,
        subcategory,
        verificationStatus,
        operatingLocations: 'Bengaluru & Pan India',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      dbStore.collection.businesses.push(biz);
      return { user, biz };
    };

    // Setup profiles for required test categories
    const itAccount = makeApprovedOwnerAndBiz(1, 'IT & Technology', 'Software Services');
    const constructionAccount = makeApprovedOwnerAndBiz(2, 'Construction & Building Materials', 'Cement');
    const engAccount = makeApprovedOwnerAndBiz(3, 'Engineering & Architecture', 'Civil Engineers');
    const agriAccount = makeApprovedOwnerAndBiz(4, 'Agriculture & Farming', 'Seeds');
    const mfgAccount = makeApprovedOwnerAndBiz(5, 'Manufacturing & Industrial', 'Machinery');
    const profAccount = makeApprovedOwnerAndBiz(6, 'Professional & Business Services', 'Chartered Accountants');
    const pendingAccount = makeApprovedOwnerAndBiz(7, 'IT & Technology', 'Web Development', 'businessman', 'pending');

    // Multi-profile user (IT Businessman + AgriTech Entrepreneur)
    const multiOwner = {
      _id: 'cat-multi-owner',
      fullName: 'Multi Profile Owner',
      email: 'multi@bizhub.test',
      roles: ['businessman', 'entrepreneur'],
      verificationStatus: 'approved',
    };
    const multiItBiz = {
      _id: 'cat-multi-it',
      ownerId: multiOwner._id,
      roleType: 'businessman',
      businessName: 'Multi IT Division',
      category: 'IT & Technology',
      subcategory: 'Networking',
      verificationStatus: 'approved',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const multiAgriBiz = {
      _id: 'cat-multi-agri',
      ownerId: multiOwner._id,
      roleType: 'entrepreneur',
      businessName: 'Multi AgriTech Startup',
      category: 'Agriculture & AgriTech',
      subcategory: 'Smart Farming',
      verificationStatus: 'approved',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    dbStore.collection.businesses.push(multiItBiz, multiAgriBiz);

    // 2. Verify getMyBusiness hydrates businesses & returns all profiles accurately
    const myMultiRes = makeMockRes();
    await getMyBusiness({ user: multiOwner, query: {} } as any, myMultiRes);
    assert.strictEqual(myMultiRes.statusCode, 200);
    assert.strictEqual(myMultiRes.body.businesses.length, 2);
    assert.strictEqual(myMultiRes.body.business.category, 'IT & Technology');

    // 3. IT & Technology user creates Laptop product & Web Development service
    const itProdRes = makeMockRes();
    await createProduct(
      {
        user: itAccount.user,
        body: {
          businessId: itAccount.biz._id,
          title: 'Dell Latitude 5540 Business Laptop',
          category: 'IT & Technology',
          subcategory: 'Laptops',
          price: 68500,
          stock: 15,
        },
      } as any,
      itProdRes
    );
    assert.strictEqual(itProdRes.statusCode, 201);
    assert.strictEqual(itProdRes.body.product.category, 'IT & Technology');
    assert.strictEqual(itProdRes.body.product.subcategory, 'Laptops');
    assert.strictEqual(itProdRes.body.product.businessId, itAccount.biz._id);

    const itServRes = makeMockRes();
    await createService(
      {
        user: itAccount.user,
        body: {
          businessId: itAccount.biz._id,
          name: 'Enterprise Cloud & Web Application Development',
          subcategory: 'Web Development', // category omitted -> auto-populated from Business Profile
          price: 45000,
        },
      } as any,
      itServRes
    );
    assert.strictEqual(itServRes.statusCode, 201);
    assert.strictEqual(itServRes.body.service.category, 'IT & Technology');
    assert.strictEqual(itServRes.body.service.subcategory, 'Web Development');

    // 4. Test remaining required categories creating valid listings
    const categorySamples = [
      { acc: constructionAccount, prodTitle: 'OPC 53 Grade Cement', prodSub: 'Cement', servName: 'Waterproofing Treatment', servSub: 'Waterproofing' },
      { acc: engAccount, prodTitle: 'CAD Structural Blueprint Set', prodSub: 'Architects', servName: 'Structural Design Audit', servSub: 'Structural Design & Load Analysis' },
      { acc: agriAccount, prodTitle: 'Hybrid Crop Seeds Pack', prodSub: 'Seeds', servName: 'Drip Irrigation Field Install', servSub: 'Irrigation' },
      { acc: mfgAccount, prodTitle: '5 HP Rotary Air Compressor', prodSub: 'Machinery', servName: 'CNC Sheet Fabrication', servSub: 'Fabrication' },
      { acc: profAccount, prodTitle: 'MSME Compliance Legal Toolkit', prodSub: 'Legal Consultants', servName: 'Monthly GST Audit Retainer', servSub: 'Accounting Services' },
    ];
    for (const sample of categorySamples) {
      const pRes = makeMockRes();
      await createProduct(
        {
          user: sample.acc.user,
          body: { businessId: sample.acc.biz._id, title: sample.prodTitle, subcategory: sample.prodSub, price: 5000 },
        } as any,
        pRes
      );
      assert.strictEqual(pRes.statusCode, 201, `Product create failed for ${sample.acc.biz.category}`);
      assert.strictEqual(pRes.body.product.category, sample.acc.biz.category);

      const sRes = makeMockRes();
      await createService(
        {
          user: sample.acc.user,
          body: { businessId: sample.acc.biz._id, name: sample.servName, subcategory: sample.servSub, price: 10000 },
        } as any,
        sRes
      );
      assert.strictEqual(sRes.statusCode, 201, `Service create failed for ${sample.acc.biz.category}`);
      assert.strictEqual(sRes.body.service.category, sample.acc.biz.category);
    }
    console.log('  ✓ Verified dynamic product & service creation across IT, Construction, Engineering, Agri, Mfg & Professional categories');

    // 5. Security & Backend Validation Tests
    // 5a. Prevent unauthorized category manipulation (IT user cannot publish Construction product/service)
    const forgedCatProd = makeMockRes();
    await createProduct(
      {
        user: itAccount.user,
        body: {
          businessId: itAccount.biz._id,
          title: 'Forged Cement Bag',
          category: 'Construction & Building Materials',
          subcategory: 'Cement',
          price: 400,
        },
      } as any,
      forgedCatProd
    );
    assert.strictEqual(forgedCatProd.statusCode, 403, 'IT user must be blocked from creating Construction product');

    const forgedCatServ = makeMockRes();
    await createService(
      {
        user: itAccount.user,
        body: {
          businessId: itAccount.biz._id,
          name: 'Forged Civil Contracting',
          category: 'Construction & Building Materials',
          subcategory: 'Building Contractors',
          price: 15000,
        },
      } as any,
      forgedCatServ
    );
    assert.strictEqual(forgedCatServ.statusCode, 403, 'IT user must be blocked from creating Construction service');

    // 5b. Reject invalid cross-category subcategory even if category is IT & Technology
    const badSubRes = makeMockRes();
    await createProduct(
      {
        user: itAccount.user,
        body: {
          businessId: itAccount.biz._id,
          title: 'Suspicious Product',
          category: 'IT & Technology',
          subcategory: 'Bricks',
          price: 1000,
        },
      } as any,
      badSubRes
    );
    assert.strictEqual(badSubRes.statusCode, 400, 'Cross-category subcategory Bricks rejected for IT business');

    // 5c. Block updateProduct from mutating category away from Business Profile
    const forgedUpdateRes = makeMockRes();
    await updateProduct(
      {
        params: { id: itProdRes.body.product._id },
        user: itAccount.user,
        body: { category: 'Construction & Building Materials', title: 'Mutated Category' },
      } as any,
      forgedUpdateRes
    );
    assert.strictEqual(forgedUpdateRes.statusCode, 403, 'updateProduct must reject unauthorized category manipulation');

    // 5d. Block creating under another user's approved businessId (middleware + controller)
    let middlewarePassed = false;
    const mwRes = makeMockRes();
    await requireApprovedBusiness(
      { user: itAccount.user, body: { businessId: constructionAccount.biz._id }, query: {} } as any,
      mwRes,
      () => { middlewarePassed = true; }
    );
    assert.strictEqual(middlewarePassed, false);
    assert.strictEqual(mwRes.statusCode, 403, 'Middleware must reject foreign businessId instead of silent fallback');

    const foreignCreateRes = makeMockRes();
    await createProduct(
      {
        user: itAccount.user,
        body: { businessId: constructionAccount.biz._id, title: 'Hijacked Listing', price: 999 },
      } as any,
      foreignCreateRes
    );
    assert.strictEqual(foreignCreateRes.statusCode, 403);

    // 5e. Block unapproved business from creating service or product
    const pendingCreateRes = makeMockRes();
    await createService(
      {
        user: pendingAccount.user,
        body: { businessId: pendingAccount.biz._id, name: 'Unapproved IT Service', price: 2000 },
      } as any,
      pendingCreateRes
    );
    assert.strictEqual(pendingCreateRes.statusCode, 403, 'Pending business must not be allowed to publish');

    // 5f. Multi-profile user must specify profile when ambiguous OR can cleanly target each profile
    const multiCreateAgri = makeMockRes();
    await createProduct(
      {
        user: multiOwner,
        body: {
          businessId: multiAgriBiz._id,
          title: 'Smart IoT Moisture Sensor',
          subcategory: 'IoT Wireless Soil Moisture & NPK Sensors',
          price: 9900,
        },
      } as any,
      multiCreateAgri
    );
    assert.strictEqual(multiCreateAgri.statusCode, 201);
    assert.strictEqual(multiCreateAgri.body.product.category, 'Agriculture & AgriTech');
    assert.strictEqual(multiCreateAgri.body.product.businessId, multiAgriBiz._id);
    console.log('  ✓ Blocked unauthorized category manipulation, foreign business spoofing & unapproved publishing');

    // 6. Marketplace filtering + strict seller privacy
    const mktItProds = makeMockRes();
    await getPublicProducts({ query: { category: 'IT & Technology', subcategory: 'Laptops' } } as any, mktItProds);
    assert.strictEqual(mktItProds.statusCode, 200);
    assert.strictEqual(mktItProds.body.data.length, 1);
    assert.strictEqual(mktItProds.body.data[0].title, 'Dell Latitude 5540 Business Laptop');
    assert.strictEqual(mktItProds.body.data[0].businessId, undefined, 'Strict seller privacy omits businessId');

    const mktItServs = makeMockRes();
    await getPublicServices({ query: { category: 'IT & Technology', search: 'Web Development' } } as any, mktItServs);
    assert.strictEqual(mktItServs.statusCode, 200);
    assert.strictEqual(mktItServs.body.data.length, 1);
    assert.strictEqual(mktItServs.body.data[0].category, 'IT & Technology');
    assert.strictEqual(mktItServs.body.data[0].businessId, undefined, 'Strict seller privacy omits businessId');
    console.log('  ✓ Marketplace category/subcategory filtering and strict seller privacy verified');

    // Sanity check allowed subcategories utility on remaining Entrepreneur categories
    for (const eCat of ENTREPRENEUR_CATEGORIES) {
      const subs = getAllowedSubcategoriesForCategory(eCat.name, 'product');
      assert(subs.length > 0, `${eCat.name} must expose allowed product subcategories`);
    }
  } finally {
    dbStore.collection.businesses = origBusinesses;
    dbStore.collection.products = origProducts;
    dbStore.collection.services = origServices;
  }
}
