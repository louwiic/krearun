import { loadTs } from './load-ts.mjs';
const coffrets=loadTs(new URL('../lib/coffrets.ts',import.meta.url));
const rewards=loadTs(new URL('../lib/rewards.ts',import.meta.url));
const blackFriday=loadTs(new URL('../lib/black-friday.ts',import.meta.url));
const rewardCheckout=loadTs(new URL('../lib/reward-checkout.ts',import.meta.url));
const birth=loadTs(new URL('../lib/birth-letter.ts',import.meta.url));
const lampPersonalizations=loadTs(new URL('../lib/lamp-personalization.ts',import.meta.url));
const keychains=loadTs(new URL('../lib/name-keychain.ts',import.meta.url));
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import * as journeys from '../lib/purchase-journey.ts';
import * as quantityPricing from '../lib/quantity-discounts.ts';
import * as noelKits from '../lib/noel-kits.ts';
import * as metropolitan from '../lib/metropolitan-shipping.ts';
const gift=loadTs(new URL('../lib/monster-gift.ts',import.meta.url));
const holderCart=loadTs(new URL('../lib/holder-cart.ts',import.meta.url));
const multicolor=loadTs(new URL('../lib/monster-multicolor.ts',import.meta.url));
import * as metadata from '../lib/checkout-item-metadata.ts';
import * as legal from '../lib/legal.ts';
import * as nos from '../lib/nos.ts';
import * as availability from '../lib/color-availability.ts';
import * as promotionDetails from '../lib/promotion-details.ts';
import * as flashOffer from '../lib/cart-flash-offer.ts';
import * as flashCookie from '../lib/cart-flash-cookie.ts';
import * as clicker from '../lib/clicker.ts';
const require=createRequire(import.meta.url);
function checkout(slug='porte-canette-monster',weightGrams=180, settings={}, productOverrides={}, inventory=[], promotion=null, failures={}) {
 const sessions=[];
 const mocks={
  "@/lib/miniature-product":loadTs(new URL("../lib/miniature-product.ts",import.meta.url)),
  "@/lib/miniature-requests":{payableMiniature:id=>id==="test-miniature"?{model:"Modèle test"}:undefined},
  "@/lib/coffrets":{...coffrets,coffretQuote:(v,q)=>coffrets.coffretQuote(v,q,failures.coffretTariffs)},
  "@/lib/gta-gift":loadTs(new URL("../lib/gta-gift.ts",import.meta.url)),
  "@/lib/rewards":rewards,
  "@/lib/reward-checkout":rewardCheckout,
  "@/lib/birth-letter":birth,
  "@/lib/monster-multicolor":multicolor,
  "@/lib/name-keychain":keychains,
  "@/lib/name-keychain-server":{validateKeychainGeometry:async()=>{}},
  "@/lib/cart-reminder-service":{attachReminderCheckout:async()=>{}},
  "@/lib/noel-kits":noelKits,
  "@/lib/auth":{isAdmin:async()=>false},
  "@/lib/purchase-journey":journeys,
  "@/lib/cart-flash-offer":flashOffer,
  "@/lib/cart-flash-cookie":flashCookie,
  '@/lib/promotion-details':promotionDetails,'@/lib/color-availability':availability,'@/lib/metropolitan-shipping':metropolitan,'@/lib/nos':nos,
  '@/lib/black-friday':{isBlackFridayCode:code=>blackFriday.isBlackFridayCode(code,failures.now)},
  '@/lib/public-copy':loadTs(new URL('../lib/public-copy.ts',import.meta.url)),
  '@/lib/holder-cart':holderCart,
  '@/lib/customer-auth':{getCustomerSession:async()=>failures.holderAccount},
  '@/lib/holder-cart-payment':{openHolderCartCheckout:async(_stripe,params)=>{sessions.push(params);return {url:'https://checkout.invalid/test'};}},
  '@/lib/monster-gift':gift,'@/lib/legal':legal,'@/lib/checkout-item-metadata':metadata,
  '@/lib/store':{getHolderRequest:async()=>failures.holderRequest,getInventoryColors:async()=>inventory,getNosLogo:async id=>id==='abc123def456ghi'?{id}:null,getSettings:async()=>settings,getProductById:async()=>{if(failures.store)throw new Error('private@example.fr');return ({id:'monster',slug,name:'Produit',active:true,variants:[],stock:10,priceCents:1790,weightGrams,images:[],colors:slug===nos.NOS_SLUG?nos.NOS_COLORS:[],...productOverrides});}},
  '@/lib/stripe':{stripeConfigured:()=>!failures.configuration,getStripe:()=>({coupons:{retrieve:async id=>({id,valid:true,amount_off:Number(id.split("-").at(-1)),currency:"eur",duration:"once"})},promotionCodes:{list:async()=>({data:promotion?[promotion]:[]})},checkout:{sessions:{create:async data=>{if(failures.stripe)throw {type:failures.stripe,message:"private@example.fr"};sessions.push(data);return {url:'https://checkout.invalid/test'};}}}})},
  '@/lib/colors':{publicColorName:v=>v},'@/lib/free-shipping':{billableProductWeight:product=>product.slug===keychains.KEYCHAIN_SLUG?0:weightGrams,hasMissingProductWeight:product=>product.slug===keychains.KEYCHAIN_SLUG?false:weightGrams<=0},
  '@/lib/shipping':{parseShippingRates:()=>[],calculateShippingCents:()=>({priceCents:577,label:'Test'})},
  '@/lib/pickup':{getPickupPoint:()=>null},'@/lib/quantity-discounts':quantityPricing,
  '@/lib/clicker':clicker,'@/lib/custom-holder':{HOLDER_SLUG:'holder'},
  '@/lib/lamp-personalization':lampPersonalizations,
 };
 const source=readFileSync(new URL('../app/api/checkout/route.ts',import.meta.url),'utf8');
 const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
 const compiled={exports:{}};new Function('require','module','exports',outputText)(name=>mocks[name]??require(name),compiled,compiled.exports);
 return {sessions,post:compiled.exports.POST};
}
function request(extra={},terms=true,customer={},body={}) {return new Request('https://krearun.re/api/checkout',{method:'POST',body:JSON.stringify({termsAccepted:terms,termsVersion:legal.LEGAL_VERSION,items:[{productId:'monster',quantity:1,color:'Blanc',...extra}],customer:{email:'test@example.invalid',firstName:'Test',lastName:'Client',phone:'0000000000',addressLine1:'Test',postalCode:'97430',city:'Test',country:'RE',...customer},...body})});}
test('Monster gift is included without a selector and replaces stale cart choices at checkout',async()=>{
 for(const value of [undefined,'1','2','forged']) {const {sessions,post}=checkout();const response=await post(request({keychainChoice:value}));assert.equal(response.status,200);const packed=JSON.parse(metadata.readCheckoutItems(sessions[0].metadata));assert.equal(packed[0].k,gift.MONSTER_GIFT);assert.match(sessions[0].line_items[0].price_data.product_data.name,/Porte-clés griffes — Blanc/);assert.equal(sessions[0].line_items[0].price_data.unit_amount,1790);}
});
test('a gift cannot be added to another product by the browser',async()=>{const {sessions,post}=checkout('other');assert.equal((await post(request({keychainChoice:gift.MONSTER_GIFT}))).status,200);assert.equal(JSON.parse(metadata.readCheckoutItems(sessions[0].metadata))[0].k,undefined);});
test('checkout rejects missing consent before creating a payment session',async()=>{const {sessions,post}=checkout();assert.equal((await post(request({},false))).status,400);assert.equal(sessions.length,0);});

test('approved requests join regular products at the trusted quote and demo baskets never create a Stripe session', async () => {
 const account={id:'bbbbbbbbbbbbbbb',email:'test@example.invalid'};
 const holder={id:'aaaaaaaaaaaaaaa',customerId:account.id,quantity:1,configuration:{bodyColorName:'Noir'},decision:{id:'decision',status:'approved',unitPriceCents:2490,shippingCents:490}};
 const items=[{productId:'monster',quantity:1,color:'Blanc'}, {productId:'custom-holder',variantId:holder.id,quantity:1,priceCents:1}];
 const real=checkout(undefined,180,{}, {}, [], null,{holderAccount:account,holderRequest:holder});
 assert.equal((await real.post(request({},true,{}, {items}))).status,200);
 const [params]=real.sessions;
 assert.deepEqual(params.line_items.map(line=>line.price_data.unit_amount),[1790,2490]);
 assert.equal(params.metadata.holderCustomerId,account.id);
 assert.equal(params.shipping_options[0].shipping_rate_data.fixed_amount.amount,577);
 assert.equal((await real.post(request({},false,{}, {items}))).status,400);
 assert.equal((await real.post(request({},true,{}, {items:[...items,items[1]]}))).status,400);
 const stranger=checkout(undefined,180,{}, {}, [], null,{holderAccount:{...account,id:'ccccccccccccccc'},holderRequest:holder});
 assert.equal((await stranger.post(request({},true,{}, {items}))).status,409);
 const demo=checkout(undefined,180,{}, {}, [], null,{holderAccount:account,holderRequest:{...holder,submissionKey:holderCart.HOLDER_CART_DEMO_KEY,decision:{...holder.decision,unitPriceCents:0}}});
 const response=await demo.post(request({},false,{}, {items}));
 assert.deepEqual(await response.json(),{simulation:true,subtotalCents:4280,shippingCents:577,totalCents:4857});
 assert.equal(demo.sessions.length,0);
});

test('mainland delivery uses the server parcel weight and preserves the quote in Stripe metadata',async()=>{
 const {sessions,post}=checkout('porte-canette-monster',501);
 assert.equal((await post(request({shippingCents:1},true,{country:'FR',postalCode:'75001'}))).status,200);
 assert.equal(sessions[0].shipping_options[0].shipping_rate_data.fixed_amount.amount,1646);
 const quote=metropolitan.readShippingQuote(sessions[0].metadata);
 assert.equal(quote.weightGrams,501);assert.equal(quote.baseCents,1646);assert.equal(quote.mode,'without_signature');
});
test('mainland parcels above 30 kg, missing weights and other overseas destinations never create payment sessions',async()=>{
 for(const [weight,postalCode,country] of [[30001,'75001','FR'],[0,'75001','FR'],[180,'97200','FR'],[180,'75001','BE']]) {
  const {sessions,post}=checkout('porte-canette-monster',weight);
  assert.equal((await post(request({},true,{country,postalCode}))).status,400);assert.equal(sessions.length,0);
 }
});


test('unlisted offers charge the saved price and reject deactivated or exhausted offers',async()=>{
 const product={privateSale:true,priceCents:4590,stock:1};
 const {sessions,post}=checkout('creation-unique-opaque-token',600,{},product);
 assert.equal((await post(request({priceCents:1,unitPriceCents:1,quantity:1}))).status,200);
 assert.equal(sessions[0].line_items[0].price_data.unit_amount,4590);
 for(const overrides of [{active:false},{stock:0}]) {
  const closed=checkout('creation-unique-opaque-token',600,{}, {...product,...overrides});
  assert.equal((await closed.post(request())).status,400);
  assert.equal(closed.sessions.length,0);
 }
});


test('NOS preserves a verified logo reference in the order and charges its saved personalization price',async()=>{
 const {sessions,post}=checkout(nos.NOS_SLUG,185,{}, {priceCents:2290,namePersonalizationEnabled:true,namePersonalizationPriceCents:0});
 assert.equal((await post(request({customName:'Logo : abc123def456ghi'}))).status,200);
 const items=JSON.parse(metadata.readCheckoutItems(sessions[0].metadata));
 assert.equal(items[0].n,'Logo : abc123def456ghi');assert.equal(sessions[0].line_items[0].price_data.unit_amount,2290);
 const invalid=checkout(nos.NOS_SLUG,185,{}, {namePersonalizationEnabled:true});
 assert.equal((await invalid.post(request({customName:'Logo : xyz123def456ghi'}))).status,400);
 assert.equal(invalid.sessions.length,0);
});


test('NOS keeps the complete custom text and the selected black, pink or white color in the order',async()=>{
 const customName='Toujours à fond avec mon porte-boisson personnalisé !';
 for(const color of ['Noir','Rose','Blanc']) {
  const {sessions,post}=checkout(nos.NOS_SLUG,185,{}, {priceCents:2290,namePersonalizationEnabled:true,namePersonalizationPriceCents:0});
  assert.equal((await post(request({customName,color}))).status,200);
  const items=JSON.parse(metadata.readCheckoutItems(sessions[0].metadata));
  assert.equal(items[0].n,customName);assert.equal(items[0].c,color);
  assert.equal(sessions[0].line_items[0].price_data.unit_amount,2290);
 }
});
test('NOS rejects an unavailable color or text longer than 60 characters before taking payment',async()=>{
 for(const values of [{color:'Bleu'},{color:'Rose',customName:'a'.repeat(61)}]) {
  const {sessions,post}=checkout(nos.NOS_SLUG,185,{}, {namePersonalizationEnabled:true});
  assert.equal((await post(request(values))).status,400);assert.equal(sessions.length,0);
 }
});

test('checkout refuses a stale unavailable filament choice before creating a payment session', async () => {
 const inventory = [{name:'Vert Neon',hex:'#d5ff3d',active:false}];
 const closed=checkout('porte-canette-monster',180,{}, {colors:[{name:'Vert néon',hex:'#d5ff3d'}]},inventory);
 assert.equal((await closed.post(request({color:'Vert Neon'}))).status,400);assert.equal(closed.sessions.length,0);
 const forged=checkout('porte-canette-monster',180,{}, {colors:[{name:'Vert néon',hex:'#d5ff3d'}]},inventory);
 assert.equal((await forged.post(request({color:'not-in-palette'}))).status,400);assert.equal(forged.sessions.length,0);
 const glasses=checkout('lunettes',180,{}, {category:'lunette',colors:[{name:'Vert néon',hex:'#d5ff3d'}]},inventory);
 assert.equal((await glasses.post(request({color:'Vert Neon'}))).status,200);
});


test('Halloween fixed discount checks articles only before creating the Stripe payment session',async()=>{
 const promotion={id:'promo_halloween',active:true,expires_at:Date.now()/1000+3600,max_redemptions:null,times_redeemed:0,restrictions:{minimum_amount:4000,minimum_amount_currency:'eur'},promotion:{coupon:{valid:true,amount_off:500,currency:'eur'}}};
 for (const priceCents of [3999,4000,4500]) {
  const {post,sessions}=checkout('other',180,{}, {priceCents},[],promotion);
  const response=await post(request({},true,{}, {promoCode:'HALLOWEEN5'}));
  assert.equal(response.status,priceCents<4000?400:200);
  if(priceCents<4000){assert.equal(sessions.length,0);assert.match((await response.json()).error,/hors frais de port/);}
  else {assert.deepEqual(sessions[0].discounts,[{promotion_code:'promo_halloween'}]);assert.equal(sessions[0].line_items[0].price_data.unit_amount,priceCents);}
 }
});

test('Christmas kit colours come from live inventory even when the product has no saved palette',async()=>{
 const inventory=[{name:'PLA Rouge',hex:'#e00000',active:true},{name:'Vert Neon',hex:'#d5ff3d',active:false}];
 const product={category:'noel',colors:[],priceCents:1490};
 const good=checkout('noel-thermoforme-2072645',100,{},product,inventory);
 assert.equal((await good.post(request({color:'Rouge'}))).status,200);
 assert.equal(JSON.parse(metadata.readCheckoutItems(good.sessions[0].metadata))[0].c,'Rouge');
 for(const color of ['Vert Neon','Inconnu','']){
  const bad=checkout('noel-thermoforme-2072645',100,{},product,inventory);
  assert.equal((await bad.post(request({color}))).status,400);assert.equal(bad.sessions.length,0);
 }
 const empty=checkout('noel-thermoforme-2072645',100,{},product,[]);
 assert.equal((await empty.post(request({color:'Rouge'}))).status,400);assert.equal(empty.sessions.length,0);
});


test('Christmas bundle checkout charges the selected stored lot price, includes its count and rejects forged lots',async()=>{
 const inventory=[{name:'Blanc',hex:'#ffffff',active:true}];
 const slug='noel-thermoforme-2072645';
 const variants=[{id:'noel-2072645-kit',name:'Kit complet · 1 décoration + 1 jeu de moules',active:true,stock:10,priceCents:2190,weightGrams:200},{id:'noel-2072645-kit-5',name:'Kit complet · 5 décorations + 1 jeu de moules',active:true,stock:10,priceCents:3230,weightGrams:300}];
 const product={category:'noel',variants,quantityDiscounts:[{minQuantity:2,percent:50}]};
 const good=checkout(slug,200,{},product,inventory);
 assert.equal((await good.post(request({variantId:variants[1].id,quantity:2,priceCents:1}))).status,200);
 const line=good.sessions[0].line_items[0];assert.equal(line.price_data.unit_amount,3230);assert.equal(line.quantity,2);assert.ok(line.price_data.product_data.name.includes('5 décorations + 1 jeu de moules'));
 assert.equal(JSON.parse(metadata.readCheckoutItems(good.sessions[0].metadata))[0].v,variants[1].id);
 const invalid=checkout(slug,200,{},product,inventory);
 assert.equal((await invalid.post(request({variantId:'noel-2072645-kit-99'}))).status,400);assert.equal(invalid.sessions.length,0);
});


test('checkout failure responses explain validation, availability and promo failures without exposing customer input',async()=>{
 const cases=[
  [checkout(),request({},false),'TERMS_REQUIRED',400],
  [checkout(),request({},true,{email:'invalid'}),'INVALID_CUSTOMER',400],
  [checkout('other',180,{}, {stock:0}),request(),'OUT_OF_STOCK',400],
  [checkout('other',180,{}, {colors:[{name:'Rouge',hex:'#ff0000'}]}),request(),'COLOR_INVALID',400],
  [checkout(),request({},true,{}, {promoCode:'secret-promo'}),'PROMO_INVALID',400],
  [checkout(),request({},true,{country:'BE'}),'SHIPPING_UNAVAILABLE',400],
  [checkout('other',180,{}, {},[],null,{configuration:true}),request(),'PAYMENT_NOT_CONFIGURED',503],
 ];
 for(const [{post,sessions},req,code,status] of cases){
  const response=await post(req);assert.equal(response.status,status);assert.equal((await response.json()).code,code);assert.equal(sessions.length,0);
  assert.match(response.headers.get('X-Checkout-Reference'),journeys.UUID);assert.equal(response.headers.get('Cache-Control'),'no-store');
 }
});

test('unexpected server failures and Stripe errors carry safe categories and a support reference',async()=>{
 for(const [failure,code,status] of [
  [{store:true},'SERVER_ERROR',500],
  [{stripe:'StripeAuthenticationError'},'STRIPE_CONFIGURATION',502],
  [{stripe:'StripeConnectionError'},'STRIPE_UNAVAILABLE',502],
  [{stripe:'StripeInvalidRequestError'},'STRIPE_REQUEST_INVALID',502],
 ]){
  const {post}=checkout('other',180,{}, {},[],null,failure);
  const response=await post(request());assert.equal(response.status,status);
  const body=await response.json();assert.equal(body.code,code);assert.ok(!JSON.stringify(body).includes('private@example.fr'));assert.match(response.headers.get('X-Checkout-Reference'),journeys.UUID);
 }
});

test('name keychain costs exactly 12 euros with no shipping for every available style',async()=>{
 const inventory=[{name:'Violet',hex:'#542b8a',active:true},{name:'Jaune',hex:'#fae933',active:true}];
 for(const style of ['relief','mono']){
  const keychainConfiguration={name:'Léa',font:'chewy',style,baseColor:'#542b8a',baseColorName:'Violet',textColor:'#fae933',textColorName:'Jaune'};
  const {post,sessions}=checkout(keychains.KEYCHAIN_SLUG,30,{},keychains.KEYCHAIN_PRODUCT,inventory);
  const response=await post(request({productId:keychains.KEYCHAIN_ID,keychainConfiguration,priceCents:1,shippingCents:999}));
  assert.equal(response.status,200);assert.equal(sessions[0].line_items[0].price_data.unit_amount,1200);
  assert.equal(sessions[0].shipping_options[0].shipping_rate_data.fixed_amount.amount,0);
  const stored=JSON.parse(metadata.readCheckoutItems(sessions[0].metadata))[0];assert.equal(stored.h.name,'Léa');assert.equal(stored.h.font,'chewy');assert.equal(stored.h.style,style);
 }
});
test('name keychain cannot be purchased with a missing name or unavailable color',async()=>{
 for(const keychainConfiguration of [undefined,{name:'Léa',font:'chewy',style:'relief',baseColor:'#000000',baseColorName:'Noir',textColor:'#ffffff',textColorName:'Blanc'}]){
  const {post,sessions}=checkout(keychains.KEYCHAIN_SLUG,30,{},keychains.KEYCHAIN_PRODUCT,[]);
  const response=await post(request({productId:keychains.KEYCHAIN_ID,keychainConfiguration}));assert.equal(response.status,400);assert.equal(sessions.length,0);
 }
});

test('included keychain shipping also stays at zero to metropolitan France',async()=>{
 const inventory=[{name:'Violet',hex:'#542b8a',active:true}];
 const keychainConfiguration={name:'Léa',font:'chewy',style:'mono',baseColor:'#542b8a',baseColorName:'Violet',textColor:'#542b8a',textColorName:'Violet'};
 const {post,sessions}=checkout(keychains.KEYCHAIN_SLUG,30,{},keychains.KEYCHAIN_PRODUCT,inventory);
 assert.equal((await post(request({productId:keychains.KEYCHAIN_ID,keychainConfiguration},true,{country:'FR',postalCode:'75001'}))).status,200);
 assert.equal(sessions[0].line_items[0].price_data.unit_amount,1200);assert.equal(sessions[0].shipping_options[0].shipping_rate_data.fixed_amount.amount,0);
});


test('Monster multicolor checkout validates every part and charges 2 euros per unit',async()=>{
 const colors=[{name:'Blanc',hex:'#ffffff'},{name:'noir',hex:'#111111'},{name:'jaune',hex:'#ffd600'}];
 const color=multicolor.monsterColorLabel({top:'Blanc',bottom:'noir',claws:'jaune'});
 const s=checkout('porte-canette-monster',180,{}, {colors});
 const response=await s.post(request({color,quantity:2}));
 assert.equal(response.status,200);
 assert.equal(s.sessions[0].line_items[0].price_data.unit_amount,1990);
 assert.match(s.sessions[0].line_items[0].price_data.product_data.name,/Griffes : jaune/);
 const unavailable=checkout('porte-canette-monster',180,{}, {colors},[{name:'jaune',hex:'#ffd600',active:false,stockGrams:0}]);
 const rejected=await unavailable.post(request({color}));
 assert.equal(rejected.status,400);
 assert.equal((await rejected.json()).code,'COLOR_OUT_OF_STOCK');
 assert.equal(unavailable.sessions.length,0);
 const invalid=await s.post(request({color:multicolor.monsterColorLabel({top:'Blanc',bottom:'inconnue',claws:'jaune'})}));
 assert.equal(invalid.status,400);
});

test('premium black/silver is charged once and cannot authorize arbitrary colors',async()=>{
 const s=checkout('porte-canette-monster',180,{}, {colors:[{name:'Noir Monster',hex:'#111313'}]});
 const response=await s.post(request({color:multicolor.monsterColorLabel(multicolor.MONSTER_PREMIUM_COLORS)}));
 assert.equal(response.status,200);
 assert.equal(s.sessions[0].line_items[0].price_data.unit_amount,1990);
 const invalid=await s.post(request({color:multicolor.monsterColorLabel({...multicolor.MONSTER_PREMIUM_COLORS,top:'inconnue'})}));
 assert.equal(invalid.status,400);
});

test('birth letter made on demand keeps every selected detail at the catalog price without ready stock',async()=>{
 const config={...birth.EMPTY_BIRTH_LETTER,initial:'L',name:'Lili',date:'2026-10-17',time:'19:35',weight:'3090',length:'49',colors:'Rose et blanc',note:'Prénom en bas',elementBaseColor:'Blanc',elementTopColor:'Blanc'};
 const details=birth.buildBirthLetter(config);
 const s=checkout(birth.BIRTH_LETTER_SLUG,600,{}, {stock:0,priceCents:3000,namePersonalizationEnabled:true,namePersonalizationPriceCents:0},[{name:'Blanc',hex:'#ffffff',active:true}]);
 const response=await s.post(request({customName:details}));assert.equal(response.status,200);
 assert.equal(s.sessions[0].line_items[0].price_data.unit_amount,3000);
 assert.match(s.sessions[0].line_items[0].price_data.product_data.name,/3090 g/);
 const invalid=await s.post(request({customName:'Lili'}));assert.equal(invalid.status,400);
 assert.equal((await invalid.json()).code,'PERSONALIZATION_INVALID');
});

test('rewards use server totals and exclude shipping from thresholds',async()=>{
 for (const [price,code,status,amount] of [[1799,'KREA050',200,50],[1800,'KREA050',200,50],[1801,'KREA050',400,0],[3499,'KREA2',400,0],[3500,'krea2',200,200]]) {
  const {post,sessions}=checkout('other',180,{}, {priceCents:price});
  const response=await post(request({},true,{}, {promoCode:code,subtotalCents:999999,rewardDiscountCents:999999}));
  assert.equal(response.status,status);
  if(status===200)assert.deepEqual(sessions[0].discounts,[{coupon:`krearun-reward-v1-${amount}`}]);
  else assert.equal(sessions.length,0);
 }
});
test('automatic quantity discounts count before reward eligibility',async()=>{
 const {post,sessions}=checkout('other',180,{}, {priceCents:1800,quantityDiscounts:[{minQuantity:2,percent:10}]});
 const response=await post(request({quantity:2},true,{}, {promoCode:'KREA2'}));
 assert.equal(response.status,400);assert.equal(sessions.length,0);
});

test('BLACK20 adds one named gift for Monster before the campaign deadline', async () => {
 const promotion={id:'promo_black20',active:true,restrictions:{},promotion:{coupon:{valid:true,percent_off:20}}};
 const body={promoCode:'BLACK20',giftName:'Léa'};
 const current=checkout('porte-canette-monster',180,{}, {}, [], promotion,{now:blackFriday.BLACK_FRIDAY_EXPIRES_AT-1});
 assert.equal((await current.post(request({quantity:2},true,{},body))).status,200);
 const [session]=current.sessions;
 assert.deepEqual(session.discounts,[{promotion_code:'promo_black20'}]);
 assert.equal(session.line_items.length,2);
 assert.equal(session.line_items[1].price_data.unit_amount,0);
 assert.equal(session.line_items[1].quantity,1);
 assert.equal(session.metadata.giftName,'Léa');
 assert.equal(session.metadata.giftOffer,'name_keychain_v1');
 for(const [slug,now] of [['other',blackFriday.BLACK_FRIDAY_EXPIRES_AT-1],['porte-canette-monster',blackFriday.BLACK_FRIDAY_EXPIRES_AT]]) {
  const rejected=checkout(slug,180,{}, {}, [], promotion,{now});
  const response=await rejected.post(request({},true,{},body));
  assert.equal((await response.json()).code,'GIFT_EXPIRED');
  assert.equal(rejected.sessions.length,0);
 }
});

test('GTA made-to-order products can be purchased without fictitious stock',async()=>{
 const {post,sessions}=checkout('porte-boisson-gta-vi',0,{}, {category:'gta-6',stock:0,preorder:true,priceCents:2490});
 assert.equal((await post(request())).status,200);
 assert.equal(sessions[0].line_items[0].price_data.unit_amount,2490);
 assert.equal(sessions[0].line_items[0].price_data.product_data.description,'Fabrication sur commande');
});

test('paid GTA order receives exactly one free pair and keeps paid subtotal / stock metadata separate',async()=>{
 const {sessions,post}=checkout('porte-boisson-gta-vi',190,{cart_name_gift_enabled:false},{category:'gta-6'});
 const response=await post(request({quantity:3},true,{}, {giftName:'Loïc'}));
 assert.equal(response.status,200);
 const session=sessions[0];
 assert.equal(session.line_items.length,3);
 assert.equal(session.line_items[0].quantity,3);
 assert.ok(session.line_items.slice(1).every(line=>line.price_data.unit_amount===0 && line.quantity===1));
 assert.match(session.line_items[2].price_data.product_data.name,/Loïc.*police GTA/);
 assert.equal(session.metadata.giftOffer,'gta_keychain_and_name_v1');
 assert.equal(JSON.parse(metadata.readCheckoutItems(session.metadata)).length,1);
});
test('GTA keychain remains free without a name; unrelated products do not get the GTA gift',async()=>{
 const gta=checkout('lampe-gta-vi',600);
 assert.equal((await gta.post(request())).status,200);
 assert.equal(gta.sessions[0].line_items.length,2);
 assert.equal(gta.sessions[0].metadata.giftOffer,'gta_keychain_and_name_v1');
 const other=checkout();assert.equal((await other.post(request())).status,200);
 assert.equal(other.sessions[0].metadata.giftOffer,undefined);
 assert.equal(other.sessions[0].line_items.length,1);
});


test('coffret checkout keeps two configurations separate and recalculates prices before packing workshop choices',async()=>{
 const tariffs={petit:{coffret_avec_poissons:2000,poissons_seuls:900,poids_coffret_g:80,poids_poissons_g:15},grand:{coffret_avec_poissons:3000,poissons_seuls:1200,poids_coffret_g:150,poids_poissons_g:25}};
 const small={formule:'coffret_avec_poissons',format:'petit',modele:'Coco',couleur:'bleu',police:'F2'};
 const large={...small,format:'grand',modele:'Sardine',police:'F4'};
 const entries=[small,large].map(coffretConfiguration=>({productId:coffrets.COFFRET_ID,quantity:2,priceCents:1,coffretConfiguration}));
 const s=checkout('other',100,{}, {},[],null,{coffretTariffs:tariffs});
 assert.equal((await s.post(request({},true,{}, {items:entries}))).status,200);
 assert.deepEqual(s.sessions[0].line_items.map(i=>i.price_data.unit_amount),[2000,3000]);
 let packed=JSON.parse(metadata.readCheckoutItems(s.sessions[0].metadata));
 assert.equal(packed.length,2);assert.notEqual(packed[0].v,packed[1].v);
 assert.equal(packed[0].b.titre,'Range ton coco');assert.equal(packed[1].b.phrase,'Poisson y bek su le tard');assert.equal(packed[1].b.police,'F4');
 entries[1].coffretConfiguration={...large,formule:'poissons_seuls'};
 assert.equal((await s.post(request({},true,{}, {items:entries}))).status,200);
 packed=JSON.parse(metadata.readCheckoutItems(s.sessions[1].metadata));
 assert.equal(packed[1].u,1200);assert.equal(packed[1].c,'');assert.equal(packed[1].b.modele,undefined);assert.equal(packed[1].b.police,undefined);
});
test('coffret checkout rejects invalid options, noninteger quantities and missing Kréarun tariffs before charging',async()=>{
 const config={formule:'coffret_avec_poissons',format:'petit',modele:'Coco',couleur:'bleu',police:'F2'};
 for(const extra of [{quantity:0},{quantity:1.5},{quantity:1,coffretConfiguration:{...config,formule:'poissons_seuls'}},{quantity:1,coffretConfiguration:{...config,police:'fake'}}]){
  const s=checkout();const response=await s.post(request({productId:coffrets.COFFRET_ID,coffretConfiguration:config,...extra}));
  assert.equal(response.status,400);assert.equal(s.sessions.length,0);
 }
});


test('confirmed coffret prices charge 9.90 and 14.90 euros from the server, irrespective of client prices',async()=>{
 const small={formule:'coffret_avec_poissons',format:'petit',modele:'Coco',couleur:'bleu',police:'F2'};
 const large={...small,format:'grand',modele:'Sardine',police:'F4'};
 const entries=[small,large].map(coffretConfiguration=>({productId:coffrets.COFFRET_ID,quantity:2,priceCents:1,coffretConfiguration}));
 const s=checkout();assert.equal((await s.post(request({},true,{}, {items:entries}))).status,200);
 assert.deepEqual(s.sessions[0].line_items.map(i=>i.price_data.unit_amount),[990,1490]);
 const packed=JSON.parse(metadata.readCheckoutItems(s.sessions[0].metadata));assert.deepEqual(packed.map(i=>[i.u,i.q]),[[990,2],[1490,2]]);
 for(const config of [small,large])assert.equal(coffrets.coffretQuote(config,1).weightGrams,100);
});

test('checkout prices a signed flash offer on the selected target and rejects expired or forged claims', async () => {
  const prior = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = 'flash-checkout-test';
  const now = Date.now();
  const offer = { id: 'flash-test', enabled: true, percent: 50, seconds: 60, startsAt: now - 1000, endsAt: now + 86400000 };
  function flashRequest(deadline, tamper = false) {
    const req = request({}, true, {}, { flashOfferId: offer.id });
    const signed = flashCookie.createCartFlashCookie(offer.id, deadline);
    req.cookies = { get: () => ({ value: tamper ? signed + 'x' : signed }) };
    return req;
  }
  try {
    const shipping = checkout('other', 180, { cart_flash_offer_json: JSON.stringify({ ...offer, target: 'shipping' }) });
    assert.equal((await shipping.post(flashRequest(now + 60000))).status, 200);
    assert.equal(shipping.sessions[0].shipping_options[0].shipping_rate_data.fixed_amount.amount, 289);
    assert.equal(shipping.sessions[0].line_items[0].price_data.unit_amount, 1790);
    assert.match(shipping.sessions[0].metadata.flashOffer, /:shipping:50$/);
    for (const expiredOrForged of [flashRequest(now - 1), flashRequest(now + 60000, true)]) {
      const result = await shipping.post(expiredOrForged);
      assert.equal(result.status, 409);
      assert.equal((await result.json()).code, 'FLASH_OFFER_EXPIRED');
    }
    assert.equal(shipping.sessions.length, 1);

    const products = checkout('other', 180, { cart_flash_offer_json: JSON.stringify({ ...offer, target: 'products' }) });
    assert.equal((await products.post(flashRequest(now + 60000))).status, 200);
    assert.equal(products.sessions[0].shipping_options[0].shipping_rate_data.fixed_amount.amount, 577);
    assert.equal(products.sessions[0].line_items[0].price_data.unit_amount, 895);
    assert.equal(JSON.parse(metadata.readCheckoutItems(products.sessions[0].metadata))[0].u, 895);
  } finally {
    if (prior === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prior;
  }
});

test('Clicker checkout charges the actual number of caps, including the symbol', async () => {
  const checkoutRequest = (text, symbol) => request({
    productId: clicker.CLICKER_PRODUCT_ID,
    clickerConfiguration: { text, symbol, characterCount: 1, baseColor: 'Blanc', capColor: 'Bleu', letterColor: 'Noir' },
  });
  const { sessions, post } = checkout();
  assert.equal((await post(checkoutRequest('ABCDEFGHI', '★'))).status, 200);
  assert.equal(sessions[0].line_items[0].price_data.unit_amount, 1200);
  assert.equal((await post(checkoutRequest('ABCDEFGHIJ', '🐾'))).status, 200);
  assert.equal(sessions[1].line_items[0].price_data.unit_amount, 1390);
  const items = JSON.parse(metadata.readCheckoutItems(sessions[1].metadata));
  assert.equal(JSON.parse(items[0].d).characterCount, 11);
  assert.equal(items[0].u, 1390);
  assert.equal((await post(checkoutRequest('ABCDEFGHIJKLMN', '★'))).status, 400);
  assert.equal(sessions.length, 2);
});

test('Game Switch checkout fixes the base and caps and saves both chosen side colors', async () => {
  const { sessions, post } = checkout();
  const configuration = { model: 'game-switch', text: 'LYAM', characterCount: 4, baseColor: 'Vert', capColor: 'Rose', letterColor: 'Or', leftColor: 'Bleu', rightColor: 'Rouge' };
  const submit = patch => post(request({ productId: clicker.CLICKER_PRODUCT_ID, clickerConfiguration: { ...configuration, ...patch } }));
  assert.equal((await submit({ rightColor: '' })).status, 400);
  assert.equal((await submit({ model: 'unknown' })).status, 400);
  assert.equal((await submit({})).status, 200);
  const [item] = JSON.parse(metadata.readCheckoutItems(sessions[0].metadata));
  assert.equal(item.c, 'Noir');
  assert.equal(item.u, 1200);
  assert.deepEqual(JSON.parse(item.d), { ...configuration, baseColor: 'Noir', capColor: 'Blanc' });
  assert.match(sessions[0].line_items[0].price_data.product_data.name, /Game Switch.*Côté gauche : Bleu · Côté droit : Rouge/);
});

test('Classic, Heart and Star variants keep their model through checkout and retain the same price tier', async () => {
  const { sessions, post } = checkout();
  for (const [index, model] of ['classic', 'heart', 'star'].entries()) {
    const clickerConfiguration = { model, text: 'ABCDEFGHIJK', characterCount: 11, baseColor: 'Blanc', capColor: 'Rose', letterColor: 'Jaune' };
    const response = await post(request({ productId: clicker.CLICKER_PRODUCT_ID, clickerConfiguration }));
    assert.equal(response.status, 200);
    const [item] = JSON.parse(metadata.readCheckoutItems(sessions[index].metadata));
    assert.deepEqual(JSON.parse(item.d), clickerConfiguration);
    assert.equal(item.u, 1390);
    assert(sessions[index].line_items[0].price_data.product_data.name.includes(clicker.CLICKER_MODELS[model].label));
  }
});

test('un code livraison ne cible que la ligne des frais de port', async () => {
  const promotion = { id: 'promo_ship', code: 'LIVRAISON30', active: true, restrictions: {}, promotion: {
    coupon: { valid: true, percent_off: 30, metadata: { target: 'shipping' }, applies_to: { products: ['krearun_shipping'] } },
  } };
  const submit = request({}, true, {}, { promoCode: promotion.code });
  const { sessions, post } = checkout('other', 180, {}, {}, [], promotion);
  assert.equal((await post(submit)).status, 200);
  const [session] = sessions;
  assert.equal(session.line_items[0].price_data.unit_amount, 1790);
  assert.deepEqual(session.line_items.at(-1), { price_data: { product: 'krearun_shipping', currency: 'eur', unit_amount: 577 }, quantity: 1 });
  assert.equal(session.shipping_options, undefined);
  assert.deepEqual(session.discounts, [{ promotion_code: promotion.id }]);
  assert.equal(session.metadata.shippingLineCents, '577');
  const free = checkout('other', 180, { free_shipping_threshold_cents: 500 }, {}, [], promotion);
  assert.equal((await free.post(request({}, true, {}, { promoCode: promotion.code }))).status, 400);
  assert.equal(free.sessions.length, 0);
});

test("la miniature utilise le prix serveur de 60 euros et la demande photo correspondante",async()=>{
 const {sessions,post}=checkout();
 const line={productId:"voiture-miniature",variantId:"test-miniature",quantity:1,priceCents:1};
 assert.equal((await post(request(line))).status,200);
 assert.equal(sessions[0].line_items[0].price_data.unit_amount,6000);
 const [saved]=JSON.parse(metadata.readCheckoutItems(sessions[0].metadata));
 assert.equal(saved.v,line.variantId);
 assert.equal(saved.n,"Modèle test");
 assert.equal((await post(request({...line,variantId:"indisponible"}))).status,409);
 assert.equal((await post(request({...line,quantity:2}))).status,409);
 assert.equal(sessions.length,1);
});
