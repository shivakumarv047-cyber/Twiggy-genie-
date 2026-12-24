import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { loadDishesFromDisk, loadRestaurantsFromDisk } from '../src/db/dataset.js';

const prisma = new PrismaClient();

async function main() {
  const restaurants = loadRestaurantsFromDisk();
  const dishes = loadDishesFromDisk();

  console.log(`Seeding ${restaurants.length} restaurants and ${dishes.length} dishes (preserving exact IDs)...`);

  await prisma.restaurant.createMany({
    data: restaurants.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      open_hours: r.open_hours,
      is_open: r.is_open,
      price_band: r.price_band,
    })),
    skipDuplicates: true,
  });

  const batchSize = 500;
  for (let i = 0; i < dishes.length; i += batchSize) {
    const batch = dishes.slice(i, i + batchSize);
    await prisma.dish.createMany({
      data: batch.map((d) => ({
        id: d.id,
        restaurant_id: d.restaurant_id,
        name: d.name,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly,
        spice_level: d.spice_level,
        allergens: d.allergens,
        price: d.price,
        prep_minutes: d.prep_minutes,
        rating: d.rating,
      })),
      skipDuplicates: true,
    });
  }

  const [rCount, dCount] = await Promise.all([
    prisma.restaurant.count(),
    prisma.dish.count(),
  ]);
  console.log(`Seed complete! DB now has ${rCount} restaurants and ${dCount} dishes.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
