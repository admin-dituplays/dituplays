export class ProductCatalog {
  constructor(containerSelector, dataUrl) {
    this.container = document.querySelector(containerSelector);
    this.dataUrl = dataUrl;

    this.catalog = this.container?.closest('[data-catalog]');
    this.category = this.catalog?.dataset.catalogCategory || 'all';

    this.featuredContainer = this.catalog?.querySelector(
      '[data-catalog-featured]'
    );

    this.unpricedContainer = this.catalog?.querySelector(
      '[data-catalog-unpriced]'
    );

    this.unpricedSection = this.catalog?.querySelector(
      '[data-catalog-unpriced-section]'
    );

    this.products = [];
    this.originalOrder = [];
    this.visibleProducts = [];

    this.exchangeRate = 41;

    // Responsive layout
    this.desktopMedia = window.matchMedia('(min-width: 64em)');
    this.tabletMedia = window.matchMedia('(min-width: 37.5em)');

    // Sorting settings
    this.SORT_EXPIRATION_TIME = 30 * 60 * 1000;
    this.storageKey = `catalogSort:${this.category}`;
    this.validSortOrders = ['default', 'asc', 'desc'];
    this.currentSortOrder = 'default';
  }

  async init() {
    if (!this.container || !this.catalog) return;

    await this.loadProducts();

    this.applySavedSorting();
    this.initSorting();
    this.initResponsiveLayout();
  }

  // Load and filter products
  async loadProducts() {
    try {
      const response = await fetch(this.dataUrl);

      if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
      }

      const products = await response.json();

      if (!Array.isArray(products)) {
        throw new Error('Invalid products JSON format');
      }

      this.originalOrder = products.filter(product => {
        if (this.category === 'all') {
          return true;
        }

        return (
          Array.isArray(product.categories) &&
          product.categories.includes(this.category)
        );
      });

      this.products = [...this.originalOrder];
    } catch (error) {
      console.error('Error loading products:', error);

      this.products = [];
      this.originalOrder = [];
    }
  }

  // Responsive featured products count
  getFeaturedCount() {
    if (this.desktopMedia.matches) {
      return 3;
    }

    if (this.tabletMedia.matches) {
      return 4;
    }

    return 2;
  }

  // Responsive layout initialization
  initResponsiveLayout() {
    if (!this.featuredContainer) return;

    let previousCount = this.getFeaturedCount();

    const updateLayout = () => {
      const currentCount = this.getFeaturedCount();

      if (currentCount === previousCount) return;

      previousCount = currentCount;

      this.renderProducts(this.visibleProducts);
    };

    this.desktopMedia.addEventListener('change', updateLayout);
    this.tabletMedia.addEventListener('change', updateLayout);
  }

  // Price validation
  isValidPrice(value) {
    return Number.isFinite(value) && value >= 0;
  }

  hasPrice(product) {
    return this.isValidPrice(product.price?.value);
  }

  hasDiscount(product) {
    const price = product.price;

    return (
      this.hasPrice(product) &&
      this.isValidPrice(price.discountedValue) &&
      price.discountedValue < price.value
    );
  }

  // Price formatting
  formatPrice(value, currency) {
    if (!this.isValidPrice(value)) return '';

    const formatted = new Intl.NumberFormat(
      currency === 'USD' ? 'en-US' : 'uk-UA',
      {
        maximumFractionDigits: 2
      }
    ).format(value);

    return currency === 'USD'
      ? `$${formatted}`
      : `${formatted} ₴`;
  }

  // Convert actual product price to UAH for sorting
  getPriceInUAH(product) {
    if (!this.hasPrice(product)) return null;

    const { price } = product;

    const value = this.hasDiscount(product)
      ? price.discountedValue
      : price.value;

    return price.currency === 'USD'
      ? value * this.exchangeRate
      : value;
  }

  // Escape HTML special characters
  escapeHtml(value) {
    const characters = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };

    return String(value ?? '').replace(
      /[&<>"']/g,
      character => characters[character]
    );
  }

  // Create product card
  createProductCard(product) {
    const hasPrice = this.hasPrice(product);
    const hasDiscount = this.hasDiscount(product);

    const id = encodeURIComponent(product.id);
    const title = this.escapeHtml(product.title);
    const alt = this.escapeHtml(product.alt || product.title);
    const image = this.escapeHtml(product.image);

    const price = hasPrice
      ? this.formatPrice(
          product.price.value,
          product.price.currency
        )
      : '';

    const discountedPrice = hasDiscount
      ? this.formatPrice(
          product.price.discountedValue,
          product.price.currency
        )
      : '';

    const discountBadge =
      hasDiscount && product.price.discountBadgeText
        ? `
          <div class="catalog-card__badge catalog-card__badge_price">
            ${this.escapeHtml(product.price.discountBadgeText)}
          </div>
        `
        : '';

    const priceMarkup = hasPrice
      ? `
        <div class="catalog-card__price-container">
          ${
            hasDiscount
              ? `
                <span class="catalog-card__price catalog-card__price_new">
                  ${discountedPrice}
                </span>

                <span class="catalog-card__price catalog-card__price_old">
                  ${price}
                </span>
              `
              : `
                <span class="catalog-card__price">
                  ${price}
                </span>
              `
          }
        </div>
      `
      : '';

    return `
      <div class="catalog__item catalog-card">
        <a href="/${id}/" class="catalog-card__link">

          <div class="catalog-card__image-container">
            <img
              src="${image}"
              alt="${alt}"
              class="catalog-card__image"
              loading="lazy"
              decoding="async"
            >

            ${discountBadge}
          </div>

          <h3 class="catalog-card__title">
            ${title}
          </h3>

        </a>

        ${priceMarkup}
      </div>
    `;
  }

  // Render product cards into a container
  renderCards(container, products) {
    if (!container) return;

    container.innerHTML = products
      .map(product => this.createProductCard(product))
      .join('');
  }

  // Render main catalog
  renderProducts(products = this.products) {
    this.visibleProducts = products;

    if (this.featuredContainer) {
      const featuredCount = this.getFeaturedCount();

      const featuredProducts = products.slice(
        0,
        featuredCount
      );

      const remainingProducts = products.slice(
        featuredCount
      );

      this.renderCards(
        this.featuredContainer,
        featuredProducts
      );

      this.renderCards(
        this.container,
        remainingProducts
      );
    } else {
      this.renderCards(this.container, products);
    }
  }

  // Check unpriced section availability
  hasUnpricedContainer() {
    return Boolean(
      this.unpricedContainer?.isConnected &&
      this.unpricedSection?.isConnected &&
      this.unpricedSection.contains(this.unpricedContainer) &&
      !this.container.contains(this.unpricedSection) &&
      !this.featuredContainer?.contains(this.unpricedSection)
    );
  }

  // Render products without a defined price
  renderUnpricedProducts(products = []) {
    if (!this.hasUnpricedContainer()) return;

    this.renderCards(
      this.unpricedContainer,
      products
    );

    this.unpricedSection.hidden = products.length === 0;
  }

  // Sort products
  sortProducts(order = 'default') {
    if (!this.validSortOrders.includes(order)) {
      order = 'default';
    }

    this.currentSortOrder = order;

    // Restore original JSON order
    if (order === 'default') {
      this.products = [...this.originalOrder];

      this.renderProducts(this.products);
      this.renderUnpricedProducts([]);

      return;
    }

    // Separate priced and unpriced products
    const pricedProducts = this.originalOrder.filter(
      product => this.hasPrice(product)
    );

    const unpricedProducts = this.originalOrder.filter(
      product => !this.hasPrice(product)
    );

    // Sort by actual price
    pricedProducts.sort((a, b) => {
      const priceA = this.getPriceInUAH(a);
      const priceB = this.getPriceInUAH(b);

      return order === 'asc'
        ? priceA - priceB
        : priceB - priceA;
    });

    this.products = [
      ...pricedProducts,
      ...unpricedProducts
    ];

    // Render separate unpriced section
    if (this.hasUnpricedContainer()) {
      this.renderProducts(pricedProducts);
      this.renderUnpricedProducts(unpricedProducts);
    } else {
      // Fallback: prevent unpriced products from disappearing
      this.renderProducts(this.products);

      if (unpricedProducts.length) {
        console.warn('Unpriced catalog section is missing or invalid');
      }
    }
  }

  // Save sorting preference
  saveSorting(order) {
    if (!this.validSortOrders.includes(order)) return;

    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({
          order,
          expires: Date.now() + this.SORT_EXPIRATION_TIME
        })
      );
    } catch (error) {
      console.warn('Unable to save catalog sorting:', error);
    }
  }

  // Restore sorting preference
  getSavedSorting() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(this.storageKey)
      );

      if (
        saved &&
        Number.isFinite(saved.expires) &&
        saved.expires > Date.now() &&
        this.validSortOrders.includes(saved.order)
      ) {
        return saved.order;
      }

      localStorage.removeItem(this.storageKey);
    } catch (error) {
      console.warn('Unable to restore catalog sorting:', error);
    }

    return 'default';
  }

  applySavedSorting() {
    const savedOrder = this.getSavedSorting();

    this.sortProducts(savedOrder);
  }

  // Initialize sorting controls
  initSorting() {
    const sortControl = this.catalog.querySelector(
      '[data-sort-control]'
    );

    if (!sortControl) return;

    const selected = sortControl.querySelector(
      '[data-sort-selected]'
    );

    const optionsContainer = sortControl.querySelector(
      '[data-sort-options]'
    );

    if (!selected || !optionsContainer) return;

    const options = optionsContainer.querySelectorAll(
      '[data-sort-order]'
    );

    const updateSelected = order => {
      options.forEach(option => {
        const isSelected = option.dataset.sortOrder === order;

        if (isSelected) {
          option.setAttribute('data-selected', 'true');
          selected.textContent = option.textContent.trim();
        } else {
          option.removeAttribute('data-selected');
        }
      });
    };

    updateSelected(this.currentSortOrder);

    // Open or close sorting dropdown
    selected.addEventListener('click', () => {
      sortControl.classList.toggle('active');
    });

    // Select sorting option
    options.forEach(option => {
      option.addEventListener('click', () => {
        const order = option.dataset.sortOrder;

        if (!this.validSortOrders.includes(order)) return;

        this.sortProducts(order);
        this.saveSorting(order);
        updateSelected(order);

        sortControl.classList.remove('active');
      });
    });

    // Close dropdown on outside click
    document.addEventListener('click', event => {
      if (!sortControl.contains(event.target)) {
        sortControl.classList.remove('active');
      }
    });
  }
}