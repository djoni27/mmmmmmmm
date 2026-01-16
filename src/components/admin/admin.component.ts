import { Component, ChangeDetectionStrategy, inject, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { FormBuilder, Validators, ReactiveFormsModule, FormArray, AbstractControl, FormControl, FormGroup } from '@angular/forms';
import { ChangeDetectorRef } from '@angular/core';
import { SettingsService } from '../../services/settings.service';
import { ProductService } from '../../services/product.service';
import { GeminiService } from '../../services/gemini.service';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { Product, Order, MarketingBot, StoreSection } from '../../models';

@Component({
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.css'],
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminComponent {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  settingsService = inject(SettingsService);
  productService = inject(ProductService);
  private fb = inject(FormBuilder);
  private geminiService = inject(GeminiService);
  private cdr = inject(ChangeDetectorRef);
  private orderService = inject(OrderService);
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);

  isGeminiConfigured = this.geminiService.isConfigured;
  geminiConfigurationError = this.geminiService.configurationError;

  settings = this.settingsService.settings;
  products = this.productService.products;
  orders = this.orderService.orders;
  activePrintMenuOrderId = signal<number | null>(null);
  showBluetoothHelp = signal(false);

  activeTab = signal('settings');
  isSidebarOpen = signal(false);

  categories = computed(() => [...new Set(this.products().map(p => p.category))]);

  uploadSuccessState = signal<{ [key: string]: boolean }>({});

  // --- AI Assistant ---
  isAIAssistantOpen = signal(false);
  aiMode = signal<'create-product' | 'generate-page' | 'generate-video' | 'research' | 'edit-image'>('create-product');
  aiAssistantState = signal<'idle' | 'processing' | 'success' | 'error'>('idle');
  aiAssistantError = signal<string | null>(null);

  // AI Forms
  aiAssistantForm = this.fb.group({
    image: ['', Validators.required],
    price: [null as number | null, [Validators.required, Validators.min(0)]],
    instructions: ['']
  });

  adForm = this.fb.group({
    productName: ['', Validators.required],
    productDescription: ['', Validators.required]
  });

  // AI Feature States
  adPageGeneratorState = signal<'idle' | 'loading' | 'success' | 'error'>('idle');

  // Veo Video Generation
  videoForm = this.fb.group({
    prompt: ['', Validators.required],
    image: ['']
  });
  videoGeneratorState = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  videoErrorMsg = signal<string | null>(null);
  standaloneVideoUrl = signal<string | null>(null);

  // Ad Generation
  generatedAd = signal<{ headline: string; subheadline: string; features: any[] } | null>(null);

  // Search Grounding
  researchQuery = new FormControl('');
  researchResult = signal<{ text: string; sources: any[] } | null>(null);
  researchState = signal<'idle' | 'loading' | 'success' | 'error'>('idle');

  // Image Editing (Nano Banana)
  imageEditForm = this.fb.group({
    originalImage: ['', Validators.required],
    prompt: ['', Validators.required]
  });
  editedImageUrl = signal<string | null>(null);
  imageEditState = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  isSelectingForAd = signal(false);

  // Delivery state
  isEditingDelivery = signal(false);
  editingDeliveryId = signal<number | null>(null);
  deliveryForm = this.fb.group({
    name: ['', Validators.required],
    fee: [0, [Validators.required, Validators.min(0)]],
  });

  // Store Section state
  isEditingSection = signal(false);
  editingSectionId = signal<number | null>(null);
  sectionForm = this.fb.group({
    id: [null],
    name: ['', Validators.required],
    productCount: [4],
    columns: [4],
    cardShape: ['default'],
    cardAnimation: ['magnetic-tilt']
  });

  // Settings form
  settingsForm = this.fb.group({
    storeName: ['', Validators.required],
    heroTitle: ['', Validators.required],
    logo: [''],
    theme: ['dark'],
    heroColor: ['#ffffff'],
    heroFont: ["'Tajawal', sans-serif"],
    heroSize: ['4rem'],
    bgImage: [''],
    bgColor: ['#0f172a'],
    heroAnimation: ['slide'],
    logoEffect: ['none'],
    logoShape: ['default'],
    cardBgColor: ['#ffffff'],
    cardTextColor: ['#1e293b'],
    cardBorderRadius: ['1.5rem'],
    cardShadow: ['0 10px 15px -3px rgb(0 0 0 / 0.1)'],
    cardAnimation: ['magnetic-tilt'],
    cardAnimationSpeed: [20, [Validators.min(5), Validators.max(60)]],
    cardShape: ['default'],
    cardShowTitle: [false],
    cardShowPrice: [false],
    notificationShape: ['default'],
    offerDisplayType: new FormControl<'beside-logo' | 'beside-cart' | 'above-hero'>('beside-cart'),
    gridColumns: [4],
    bgOverlayColor: ['#000000'],
    bgOverlayOpacity: [0.3, [Validators.min(0), Validators.max(1)]],
    footer: this.fb.group({
      aboutText: [''],
      contactEmail: ['', Validators.email],
      socialLinks: this.fb.group({
        facebook: [''],
        instagram: [''],
        twitter: [''],
        telegram: [''],
        tiktok: [''],
        youtube: ['']
      }),
      quickLinks: this.fb.array([])
    })
  });

  get quickLinks(): FormArray { return this.settingsForm.get('footer.quickLinks') as FormArray; }

  // Notifications form
  notificationsForm = this.fb.group({
    method: ['none', Validators.required],
    destination: [''],
    verificationCode: [''],
  });
  verificationState = signal<'idle' | 'pending' | 'error'>('idle');
  private generatedCode = signal<string | null>(null);

  // Product state
  isEditingProduct = signal(false);
  editingProductId = signal<number | null>(null);

  productForm = this.fb.group({
    name: ['', Validators.required],
    price: [0, [Validators.required, Validators.min(0)]],
    category: ['', Validators.required],
    image: ['', Validators.required],
    description: [''],
    variants: this.fb.array([]),
  });

  newVariantForm = this.fb.group({
    color: ['#000000', Validators.required],
    image: [''],
    sizes: [''],
  });

  generatingImageForVariantIndex = signal<number | null>(null);
  editingVariantImageIndex = signal<number | null>(null);

  // Marketing Hot state
  marketingBotForm = this.fb.group({
    id: [''],
    name: ['', Validators.required],
    productIds: this.fb.control<number[]>([]),
    discountPercentage: [20, [Validators.required, Validators.min(1), Validators.max(99)]],
    durationHours: [24, [Validators.required, Validators.min(1)]],
  });
  isEditingBot = signal(false);

  isProductSelectorOpen = signal(false);
  editingBotFormForProducts = signal<FormGroup | null>(null);
  tempSelectedIds = signal<Set<number>>(new Set());

  // Camera state
  @ViewChild('videoPlayer') videoPlayer?: ElementRef<HTMLVideoElement>;
  @ViewChild('photoCanvas') photoCanvas?: ElementRef<HTMLCanvasElement>;
  isCameraOpen = signal(false);
  activeImageControl = signal<FormControl | null>(null);
  showCameraPermissionHelp = signal(false);

  get variants(): FormArray {
    return this.productForm.get('variants') as FormArray;
  }

  ngOnInit() {
    const currentSettings = this.settingsService.settings();
    this.settingsForm.patchValue(currentSettings as any);

    const quickLinksArray = this.settingsForm.get('footer.quickLinks') as FormArray;
    quickLinksArray.clear();
    if (currentSettings.footer && currentSettings.footer.quickLinks) {
      currentSettings.footer.quickLinks.forEach(link => {
        quickLinksArray.push(this.fb.group({ label: [link.label], url: [link.url] }));
      });
    }
    while (quickLinksArray.length < 2) { quickLinksArray.push(this.fb.group({ label: [''], url: [''] })); }

    this.notificationsForm.patchValue(currentSettings.notifications);
    this.route.queryParams.subscribe(params => { if (params['tab']) { this.activeTab.set(params['tab']); } });

    this.notificationsForm.get('method')?.valueChanges.subscribe(() => {
      this.notificationsForm.get('destination')?.reset('');
    });

    // Auto-save logo/bg if changed via URL
    this.settingsForm.get('logo')?.valueChanges.subscribe(value => {
      if (this.settingsForm.get('logo')?.dirty) {
        this.settingsService.updateSettings({ logo: value || '' });
      }
    });
    this.settingsForm.get('bgImage')?.valueChanges.subscribe(value => {
      if (this.settingsForm.get('bgImage')?.dirty) {
        this.settingsService.updateSettings({ bgImage: value || '' });
      }
    });
    this.settingsForm.get('bgColor')?.valueChanges.subscribe(value => {
      if (this.settingsForm.get('bgColor')?.dirty) {
        this.settingsForm.get('bgImage')?.setValue('', { emitEvent: false });
        this.settingsService.updateSettings({ bgColor: value || '#0f172a', bgImage: '' });
      }
    });
  }

  getActiveTabName(): string {
    const tabs: { [key: string]: string } = {
      'settings': 'الإعدادات والمظهر',
      'orders': 'الطلبات',
      'products': 'المنتجات',
      'sections': 'أقسام المتجر',
      'categories': 'التصنيفات',
      'delivery': 'شركات التوصيل',
      'notifications': 'الإشعارات',
      'contact': 'معلومات الاتصال',
      'marketing': 'المسوق الذكي'
    };
    return tabs[this.activeTab()] || 'لوحة التحكم';
  }

  private resizeAndEncodeImage(file: File, maxSize: number = 800): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e: ProgressEvent<FileReader>) => {
        if (!e.target?.result) return reject(new Error("FileReader did not return a result."));
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let { width, height } = img;

          if (width > height) {
            if (width > maxSize) {
              height = Math.round(height * (maxSize / width));
              width = maxSize;
            }
          } else {
            if (height > maxSize) {
              width = Math.round(width * (maxSize / height));
              height = maxSize;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error("Failed to get canvas context"));
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve(dataUrl);
        };
        img.onerror = () => reject(new Error("Failed to load image for resizing from data URL."));
        img.src = e.target.result as string;
      };
      reader.onerror = () => reject(new Error("FileReader failed to read file."));
      reader.readAsDataURL(file);
    });
  }

  handleFileInputChange(inputEl: HTMLInputElement, control: AbstractControl, successKey: string) {
    const files = inputEl.files;
    if (!files || files.length === 0) {
      if (inputEl) inputEl.value = '';
      return;
    }
    const file = files[0];
    if (inputEl) inputEl.value = '';

    if (file && file.type.startsWith('image/')) {
      this.resizeAndEncodeImage(file).then(dataUrl => {
        control.setValue(dataUrl);
        control.markAsDirty();
        this.cdr.markForCheck(); // Manually trigger change detection
        this.uploadSuccessState.update(s => ({ ...s, [successKey]: true }));
        setTimeout(() => {
          this.uploadSuccessState.update(s => ({ ...s, [successKey]: false }));
          this.cdr.markForCheck();
        }, 2000);
      }).catch(error => {
        console.error('Error processing image:', error);
        alert('حدث خطأ أثناء معالجة الصورة.');
      });
    }
  }

  async openCamera(control: AbstractControl | null) {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      alert('واجهة برمجة تطبيقات الكاميرا غير متوفرة في هذا المتصفح.');
      console.error('Camera API (navigator.mediaDevices) not available.');
      return;
    }

    this.activeImageControl.set(control as FormControl);

    // Use Permissions API to check status first
    if (typeof navigator.permissions?.query === 'function') {
      try {
        const permissionStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (permissionStatus.state === 'denied') {
          this.showCameraPermissionHelp.set(true);
          return;
        }
      } catch (err) {
        console.warn("Permissions API not fully supported or failed, proceeding with direct camera access attempt.", err);
      }
    }

    await this.setupCameraStream();
  }

  private async setupCameraStream() {
    this.isCameraOpen.set(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      setTimeout(() => {
        if (this.videoPlayer) {
          this.videoPlayer.nativeElement.srcObject = stream;
        }
      }, 50);
    } catch (err) {
      console.error("Error accessing camera: ", err);
      this.isCameraOpen.set(false);
      if (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        this.showCameraPermissionHelp.set(true);
      } else {
        let errorMessage = 'حدث خطأ غير متوقع عند محاولة الوصول إلى الكاميرا.';
        if (err instanceof Error) {
          if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            errorMessage = 'لم يتم العثور على كاميرا. يرجى التأكد من توصيل كاميرا وتشغيلها.';
          }
        }
        alert(errorMessage);
      }
    }
  }

  closeCamera() {
    if (this.videoPlayer && this.videoPlayer.nativeElement.srcObject) {
      (this.videoPlayer.nativeElement.srcObject as MediaStream).getTracks().forEach(track => track.stop());
    }
    this.isCameraOpen.set(false);
    this.activeImageControl.set(null);
  }

  captureImage() {
    const control = this.activeImageControl();
    if (control && this.videoPlayer && this.photoCanvas) {
      const video = this.videoPlayer.nativeElement;
      const canvas = this.photoCanvas.nativeElement;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      control.setValue(dataUrl);
      this.closeCamera();
    }
  }

  closeCameraPermissionHelp() {
    this.showCameraPermissionHelp.set(false);
  }

  saveSettings() {
    if (this.settingsForm.valid) {
      this.settingsService.updateSettings(this.settingsForm.getRawValue() as any);
      this.settingsService.showToast('تم حفظ الإعدادات والمظهر');
    }
  }

  saveNotifications() {
    if (this.notificationsForm.valid) {
      this.settingsService.updateSettings({ notifications: this.notificationsForm.value as any });
      this.settingsService.showToast('تم حفظ إعدادات الإشعارات');
    }
  }

  sendVerificationCode() {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    this.generatedCode.set(code);
    this.notificationService.sendVerificationCode(code);
    this.verificationState.set('pending');
  }

  confirmVerification() {
    if (this.notificationsForm.value.verificationCode === this.generatedCode()) {
      this.settingsService.updateSettings({ notifications: { ...this.settings().notifications, verified: true } });
      this.verificationState.set('idle');
    } else {
      this.verificationState.set('error');
    }
  }

  renameCategory(oldCategory: string) {
    const newCategory = prompt(`إعادة تسمية التصنيف "${oldCategory}":`, oldCategory);
    if (newCategory && newCategory !== oldCategory) {
      this.productService.updateCategory(oldCategory, newCategory);
    }
  }

  deleteCategory(category: string) {
    if (confirm(`هل أنت متأكد من حذف التصنيف "${category}" وجميع منتجاته؟`)) {
      this.productService.deleteCategory(category);
    }
  }

  // Store Section Methods
  saveSection() {
    const val = this.sectionForm.value;
    if (this.isEditingSection() && this.editingSectionId())
      this.settingsService.updateStoreSection({ ...val, id: this.editingSectionId()! } as any);
    else
      this.settingsService.addStoreSection(val as any);
    this.cancelSectionEdit();
  }

  editSection(s: StoreSection) {
    this.isEditingSection.set(true);
    this.editingSectionId.set(s.id);
    this.sectionForm.patchValue(s);
  }

  deleteSection(id: number) {
    if (confirm('حذف؟'))
      this.settingsService.deleteStoreSection(id);
  }

  cancelSectionEdit() {
    this.isEditingSection.set(false);
    this.sectionForm.reset({ productCount: 4, columns: 4 });
  }

  // Delivery Company Methods
  saveDeliveryCompany() {
    if (this.deliveryForm.invalid) return;
    if (this.isEditingDelivery() && this.editingDeliveryId() !== null) {
      this.settingsService.updateDeliveryCompany({ id: this.editingDeliveryId()!, ...this.deliveryForm.value as any });
    } else {
      this.settingsService.addDeliveryCompany(this.deliveryForm.value as any);
    }
    this.settingsService.showToast('تم حفظ شركة التوصيل');
    this.cancelDeliveryEdit();
  }

  editCompany(company: { id: number; name: string; fee: number }) {
    this.isEditingDelivery.set(true);
    this.editingDeliveryId.set(company.id);
    this.deliveryForm.setValue({ name: company.name, fee: company.fee });
  }

  deleteCompany(id: number) {
    this.settingsService.deleteDeliveryCompany(id);
  }

  cancelDeliveryEdit() {
    this.isEditingDelivery.set(false);
    this.editingDeliveryId.set(null);
    this.deliveryForm.reset({ name: '', fee: 0 });
  }

  addQuickLink() {
    this.quickLinks.push(this.fb.group({ label: [''], url: [''] }));
  }

  removeQuickLink(i: number) {
    this.quickLinks.removeAt(i);
  }

  createVariantGroup(variant: any) {
    return this.fb.group({
      color: [variant.color, Validators.required],
      image: [variant.image],
      sizes: [variant.sizes.join(', ')]
    });
  }

  addVariant() {
    if (this.newVariantForm.invalid) return;
    const variantValue = this.newVariantForm.getRawValue();
    const needsImageGeneration = !variantValue.image && variantValue.color;

    const variantGroup = this.fb.group({
      color: [variantValue.color, Validators.required],
      image: [variantValue.image],
      sizes: [variantValue.sizes]
    });

    this.variants.push(variantGroup);

    if (needsImageGeneration) {
      const newIndex = this.variants.controls.length - 1;
      const newVariantControl = this.variants.at(newIndex);
      this.generateVariantImage(newVariantControl, newIndex);
    }

    this.newVariantForm.reset({ color: '#000000', image: '', sizes: '' });
  }

  async generateVariantImage(variantGroup: AbstractControl, index: number) {
    const imageControl = variantGroup.get('image');
    const colorControl = variantGroup.get('color');
    const productName = this.productForm.get('name')?.value;

    if (!imageControl || !colorControl || !productName) {
      alert('يرجى إدخال اسم المنتج ولون النوع أولاً.');
      return;
    }

    this.generatingImageForVariantIndex.set(index);
    try {
      const prompt = `صورة فوتوغرافية احترافية لمنتج تجارة إلكترونية: ${productName}، اللون: ${colorControl.value}. تتوسط الصورة خلفية بيضاء نظيفة وبسيطة.`;
      const base64Image = await this.geminiService.generateImage(prompt);
      imageControl.setValue(`data:image/jpeg;base64,${base64Image}`);
    } catch (error) {
      console.error('Failed to generate variant image:', error);
      let message = 'فشل توليد الصورة. يرجى المحاولة مرة أخرى.';
      let detail = '';
      if (error instanceof Error) {
        detail = error.message;
      } else if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
        detail = error.message;
      } else if (typeof error === 'string' && error.length > 0) {
        detail = error;
      } else if (error) {
        try {
          const errorString = JSON.stringify(error);
          if (errorString !== '{}') detail = errorString;
        } catch { }
      }
      let fullMessage = message;
      if (detail) {
        fullMessage += `\n\n${detail}`;
      }
      alert(fullMessage);
    } finally {
      this.generatingImageForVariantIndex.set(null);
    }
  }

  removeVariant(index: number) {
    this.variants.removeAt(index);
  }

  saveProduct() {
    if (this.productForm.invalid) return;
    const formValue = this.productForm.getRawValue();
    const productData = {
      ...formValue,
      variants: formValue.variants.map((v: any) => ({
        ...v,
        sizes: v.sizes.split(',').map((s: string) => s.trim()).filter((s: string) => s)
      }))
    };
    if (this.isEditingProduct() && this.editingProductId() !== null) {
      this.productService.updateProduct({ ...productData, id: this.editingProductId()! });
    } else {
      this.productService.addProduct(productData as Omit<Product, 'id'>);
    }
    this.settingsService.showToast('تم حفظ المنتج');
    this.cancelProductEdit();
  }

  editProduct(product: Product) {
    this.isEditingProduct.set(true);
    this.editingProductId.set(product.id);
    this.productForm.patchValue(product);
    this.variants.clear();
    product.variants.forEach(variant => {
      this.variants.push(this.createVariantGroup(variant));
    });
  }

  deleteProduct(id: number) {
    if (confirm('حذف؟')) this.productService.deleteProduct(id);
  }

  cancelProductEdit() {
    this.isEditingProduct.set(false);
    this.editingProductId.set(null);
    this.productForm.reset({ name: '', price: 0, category: '', image: '', description: '' });
    this.variants.clear();
    this.newVariantForm.reset({ color: '#000000', image: '', sizes: '' });
  }

  // Marketing Bot Methods
  openProductSelector(formGroup: FormGroup) {
    this.editingBotFormForProducts.set(formGroup);
    const currentIds = formGroup.get('productIds')?.value || [];
    this.tempSelectedIds.set(new Set(currentIds));
    this.isProductSelectorOpen.set(true);
    this.isSelectingForAd.set(false);
  }

  openProductSelectorForAd() {
    this.isSelectingForAd.set(true);
    this.isProductSelectorOpen.set(true);
    this.tempSelectedIds.set(new Set());
  }

  closeProductSelector() {
    this.isProductSelectorOpen.set(false);
    this.editingBotFormForProducts.set(null);
    this.tempSelectedIds.set(new Set());
  }

  isProductSelectedInModal(productId: number): boolean {
    return this.tempSelectedIds().has(productId);
  }

  toggleProductInModal(productId: number) {
    if (this.isSelectingForAd()) {
      this.tempSelectedIds.set(new Set([productId]));
    } else {
      this.tempSelectedIds.update(currentSet => {
        if (currentSet.has(productId)) {
          currentSet.delete(productId);
        } else {
          currentSet.add(productId);
        }
        return new Set(currentSet);
      });
    }
  }

  confirmProductSelection() {
    if (this.isSelectingForAd()) {
      const pid = [...this.tempSelectedIds()][0];
      const p = this.products().find(x => x.id === pid);
      if (p) this.adForm.patchValue({ productName: p.name, productDescription: p.description });
    } else {
      const form = this.editingBotFormForProducts();
      if (form) {
        form.get('productIds')?.setValue(Array.from(this.tempSelectedIds()));
        form.markAsDirty();
      }
    }
    this.closeProductSelector();
  }

  editBot(bot: MarketingBot) {
    this.isEditingBot.set(true);
    this.marketingBotForm.patchValue(bot);
  }

  cancelBotEdit() {
    this.isEditingBot.set(false);
    this.marketingBotForm.reset({
      id: '',
      name: '',
      productIds: [],
      discountPercentage: 20,
      durationHours: 24,
    });
  }

  // FIXED saveBot() method
  saveBot() {
    if (this.marketingBotForm.invalid) return;
    const botData = this.marketingBotForm.getRawValue();

    // Check if we're editing AND have a valid ID
    if (this.isEditingBot() && botData.id) {
      const existingBot = this.settings().marketingBots.find(b => b.id === botData.id);
      if (existingBot) {
        this.settingsService.updateMarketingBot({
          ...existingBot,
          ...botData,
        });
        this.settingsService.showToast('تم تحديث المسوق بنجاح ✓');
      }
    } else {
      // Adding new bot
      const { id, ...newBotData } = botData;
      this.settingsService.addMarketingBot(newBotData as Omit<MarketingBot, 'id' | 'enabled' | 'offerEndDate'>);
      this.settingsService.showToast('تم إضافة مسوق جديد بنجاح ✓');
    }
    this.cancelBotEdit();
  }

  deleteBot(botId: string) {
    if (confirm('هل أنت متأكد من حذف هذا المسوق الذكي؟')) {
      this.settingsService.deleteMarketingBot(botId);
    }
  }

  toggleBot(bot: MarketingBot) {
    const updatedBot = { ...bot, enabled: !bot.enabled };
    if (updatedBot.enabled) {
      const endDate = new Date();
      endDate.setHours(endDate.getHours() + bot.durationHours);
      updatedBot.offerEndDate = endDate.toISOString();
    } else {
      updatedBot.offerEndDate = null;
    }
    this.settingsService.updateMarketingBot(updatedBot);
  }

  // --- AI Actions ---
  openAIAssistant() {
    this.isAIAssistantOpen.set(true);
    this.aiAssistantState.set('idle');
  }

  closeAIAssistant() {
    this.isAIAssistantOpen.set(false);
  }

  switchAIMode(mode: any) {
    this.aiMode.set(mode);
  }

  async createProductWithAI() {
    if (!this.geminiService.isConfigured()) return alert('API Key Missing');
    this.aiAssistantState.set('processing');
    try {
      const val = this.aiAssistantForm.value;
      const details = await this.geminiService.generateProductDetailsFromImage(val.image!.split(',')[1], val.price!, this.categories());
      this.productService.addProduct({ name: details.name, price: val.price!, category: details.category, description: details.description, image: val.image!, variants: [] });
      this.aiAssistantState.set('success');
      setTimeout(() => this.closeAIAssistant(), 1500);
    } catch { this.aiAssistantState.set('error'); }
  }

  async generateLandingPageOnly() {
    this.adPageGeneratorState.set('loading');
    try {
      const val = this.adForm.value;
      const copy = await this.geminiService.generateAdCopy(val.productName!, val.productDescription!);
      this.generatedAd.set({ ...copy, features: copy.features.map(f => ({ ...f, image: null })) });
      this.adPageGeneratorState.set('success');
    } catch { this.adPageGeneratorState.set('error'); }
  }

  async generateVideoStandalone() {
    this.videoGeneratorState.set('loading');
    try {
      const val = this.videoForm.value;
      const imageBase64 = val.image ? val.image.split(',')[1] : undefined;
      const url = await this.geminiService.generateMarketingVideo(val.prompt!, imageBase64);
      this.standaloneVideoUrl.set(url);
      this.videoGeneratorState.set('success');
    } catch (e: any) {
      this.videoErrorMsg.set(e.message);
      this.videoGeneratorState.set('error');
    }
  }

  async performResearch() {
    if (!this.researchQuery.value) return;
    this.researchState.set('loading');
    try {
      const res = await this.geminiService.researchMarketTrends(this.researchQuery.value);
      this.researchResult.set(res);
      this.researchState.set('success');
    } catch { this.researchState.set('error'); }
  }

  async performImageEdit() {
    if (this.imageEditForm.invalid) return;
    this.imageEditState.set('loading');
    const val = this.imageEditForm.value;
    try {
      const result = await this.geminiService.editProductImage(val.originalImage!.split(',')[1], val.prompt!);
      if (result) {
        this.editedImageUrl.set(result);
        this.imageEditState.set('success');
      } else {
        this.imageEditState.set('error');
      }
    } catch { this.imageEditState.set('error'); }
  }

  populateAdForm(p: Product) {
    this.adForm.patchValue({ productName: p.name, productDescription: p.description });
    this.switchAIMode('generate-page');
    this.openAIAssistant();
  }

  shareGeneratedAd() {
    alert('تم النسخ');
  }

  downloadVideo() {
    const a = document.createElement('a');
    a.href = this.standaloneVideoUrl()!;
    a.download = 'video.mp4';
    a.click();
  }

  downloadEditedImage() {
    const a = document.createElement('a');
    a.href = this.editedImageUrl()!;
    a.download = 'edited-image.jpg';
    a.click();
  }

  logout() {
    this.authService.logout();
  }

  formatOrderAsText(order: Order): string {
    const paymentMethodMap = {
      cod: 'الدفع عند الإستلام',
      baridi: 'بريدي موب',
      visa: 'بطاقة فيزا'
    };
    const paymentMethodText = paymentMethodMap[order.paymentMethod as keyof typeof paymentMethodMap] || order.paymentMethod;

    let text = `
طلب جديد من متجر: ${this.settings().storeName}
================================
** معلومات الزبون **
الاسم: ${order.customer.name}
الهاتف: ${order.customer.phone}
الولاية: ${order.customer.wilaya}, ${order.customer.city}
البريد الإلكتروني: ${order.customer.email || 'لم يحدد'}
شركة التوصيل: ${order.deliveryCompany}
طريقة الدفع: ${paymentMethodText}
================================
** المنتجات المطلوبة **
`;
    order.items.forEach(item => {
      text += `- ${item.name} (x${item.quantity}) - السعر: ${item.price.toLocaleString()} د.ج\n`;
    });

    text += `
================================
** ملخص الدفع **
المجموع الفرعي: ${order.subtotal.toLocaleString()} د.ج
شحن للولاية: ${order.shipping.toLocaleString()} د.ج
رسوم شركة التوصيل: ${order.deliveryFee.toLocaleString()} د.ج
--------------------------------
الإجمالي للدفع: ${order.total.toLocaleString()} د.ج
================================
    `;
    return text.trim();
  }

  downloadOrder(order: Order) {
    if (!order) return;
    const text = this.formatOrderAsText(order);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `order-${order.customer.phone}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  printOrder() {
    window.print();
  }

  togglePrintOptions(event: Event, orderId: number | undefined) {
    event.stopPropagation();
    if (orderId === undefined) return;
    this.activePrintMenuOrderId.update(id => (id === orderId ? null : orderId));
  }

  printViaWifi() {
    this.printOrder();
    this.activePrintMenuOrderId.set(null);
  }

  openBluetoothHelp() {
    this.showBluetoothHelp.set(true);
    this.activePrintMenuOrderId.set(null);
  }

  closeBluetoothHelp() {
    this.showBluetoothHelp.set(false);
  }

  deleteOrder(event: MouseEvent, order: Order) {
    event.stopPropagation();
    if (order.id && confirm(`هل أنت متأكد من حذف طلب الزبون ${order.customer.name}؟`)) {
      this.orderService.deleteOrder(order.id);
    }
  }
}
