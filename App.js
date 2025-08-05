// Para ejecutar este código, necesitas tener un proyecto de Expo.
// Crea uno con `npx create-expo-app mi-tiendita-pos`
// Luego, instala las dependencias:
// `npx expo install @react-navigation/native @react-navigation/bottom-tabs @react-navigation/stack expo-vector-icons expo-camera`
// Finalmente, reemplaza el contenido de tu App.js con este código.

import React, { useState, createContext, useContext, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Modal,
  Alert,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';

// --- CONTEXTO GLOBAL DE LA APP ---
const AppContext = createContext();

// Datos iniciales de ejemplo
const MOCK_PRODUCTS = [
  { id: '1', name: 'Leche 1L', price: 25.5, barcode: '7501055300077' },
  { id: '2', name: 'Pan de Caja', price: 42.0, barcode: '7501030467367' },
  { id: '3', name: 'Huevo 12pzas', price: 38.0, barcode: '7501030412345' },
  { id: '4', name: 'Jamón 250g', price: 55.75, barcode: '7501040056789' },
  { id: '5', name: 'Queso Oaxaca 400g', price: 89.9, barcode: '7501040011223' },
  { id: '6', name: 'Refresco 600ml', price: 17.0, barcode: '7501055312345' },
];

const AppProvider = ({ children }) => {
  const [products, setProducts] = useState(MOCK_PRODUCTS);
  const [cart, setCart] = useState([]);
  const [sales, setSales] = useState([]);
  const [user, setUser] = useState(null);

  // --- Lógica del Carrito ---
  const addToCart = (product) => {
    setCart((prevCart) => {
      const existingProduct = prevCart.find((item) => item.id === product.id);
      if (existingProduct) {
        return prevCart.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prevCart, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (productId) => {
    setCart((prevCart) => prevCart.filter((item) => item.id !== productId));
  };

  const updateQuantity = (productId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(productId);
    } else {
      setCart((prevCart) =>
        prevCart.map((item) =>
          item.id === productId ? { ...item, quantity } : item
        )
      );
    }
  };

  // --- Lógica de Ventas ---
  const finalizeSale = () => {
    if (cart.length === 0) {
      Alert.alert('Carrito vacío', 'Agrega productos antes de finalizar la venta.');
      return;
    }
    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const newSale = {
      id: Date.now().toString(),
      date: new Date(),
      items: [...cart],
      total: total,
    };
    setSales((prevSales) => [newSale, ...prevSales]);
    setCart([]);
    Alert.alert('Venta Exitosa', `Venta registrada por $${total.toFixed(2)}`);
  };

  // --- Lógica de Productos ---
  const addProduct = (product) => {
    setProducts((prev) => [...prev, { ...product, id: Date.now().toString() }]);
  };

  const updateProduct = (updatedProduct) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p))
    );
  };

  const deleteProduct = (productId) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    removeFromCart(productId);
  };

  // --- Lógica de Autenticación ---
  const login = (username, password) => {
    if (username.toLowerCase() === 'admin' && password === '1234') {
      setUser({ username: 'admin' });
      return true;
    }
    Alert.alert('Error', 'Usuario o contraseña incorrectos.');
    return false;
  };

  const logout = () => {
    setUser(null);
  };

  const value = {
    products,
    cart,
    sales,
    user,
    addToCart,
    removeFromCart,
    updateQuantity,
    finalizeSale,
    addProduct,
    updateProduct,
    deleteProduct,
    login,
    logout,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

const useAppContext = () => useContext(AppContext);

// --- PANTALLAS DE LA APP ---

// 1. Pantalla de Inicio de Sesión
function LoginScreen({ navigation }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { login } = useAppContext();

  const handleLogin = () => {
    if (login(username, password)) {
      navigation.replace('MainApp');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.loginContainer}>
        <Ionicons name="cart" size={80} color="#4A90E2" />
        <Text style={styles.title}>Mi Tiendita POS</Text>
        <TextInput
          style={styles.input}
          placeholder="Usuario (admin)"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          placeholder="Contraseña (1234)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <TouchableOpacity style={styles.button} onPress={handleLogin}>
          <Text style={styles.buttonText}>Iniciar Sesión</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

// 2. Pantalla Principal del Punto de Venta (POS)
function POSScreen() {
  const { products, cart, addToCart, finalizeSale, updateQuantity } = useAppContext();
  const [searchQuery, setSearchQuery] = useState('');
  const [isScannerVisible, setScannerVisible] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  // --- CAMBIO: Nuevo estado para controlar si ya se escaneó ---
  const [scanned, setScanned] = useState(false);

  // --- CAMBIO: La lógica de escaneo ahora previene múltiples llamadas ---
  const handleBarcodeScanned = ({ data }) => {
    setScanned(true); // Marcar como escaneado para desactivar el escáner
    const product = products.find((p) => p.barcode === data);
    if (product) {
      addToCart(product);
      Alert.alert(
        'Producto Encontrado',
        `${product.name} ha sido agregado al carrito.`,
        // Al presionar OK, se cierra el modal. El escáner se reactivará la próxima vez que se abra.
        [{ text: 'OK', onPress: () => setScannerVisible(false) }]
      );
    } else {
      Alert.alert(
        'Error',
        'Producto no encontrado con este código de barras.',
        // Si hay un error, permitimos que se vuelva a escanear inmediatamente.
        [{ text: 'OK', onPress: () => setScanned(false) }]
      );
    }
  };
  
  const openScanner = async () => {
    if (!permission) {
      return;
    }
    if (!permission.granted) {
      const { status } = await requestPermission();
      if (status !== 'granted') {
          Alert.alert("Permiso denegado", "No se puede acceder a la cámara.");
          return;
      }
    }
    // --- CAMBIO: Reiniciar el estado 'scanned' cada vez que se abre el modal ---
    setScanned(false);
    setScannerVisible(true);
  };

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.barcode.includes(searchQuery)
  );

  const cartTotal = useMemo(() =>
    cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Modal del Escáner */}
      <Modal
        visible={isScannerVisible}
        onRequestClose={() => setScannerVisible(false)}
      >
        <View style={{ flex: 1 }}>
          <CameraView
            // --- CAMBIO: El escáner solo funciona si `scanned` es false ---
            onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
            style={StyleSheet.absoluteFillObject}
          />
          <TouchableOpacity
            style={styles.closeScannerButton}
            onPress={() => setScannerVisible(false)}
          >
            <Ionicons name="close-circle" size={40} color="white" />
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Vista Principal */}
      <View style={styles.posContainer}>
        {/* Panel de Búsqueda y Productos */}
        <View style={{ flex: 1, padding: 10 }}>
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por nombre o código..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <TouchableOpacity onPress={openScanner}>
              <Ionicons name="barcode-sharp" size={30} color="#555" />
            </TouchableOpacity>
          </View>
          <FlatList
            data={filteredProducts}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.productItem}
                onPress={() => addToCart(item)}
              >
                <Text style={styles.productName}>{item.name}</Text>
                <Text style={styles.productPrice}>${item.price.toFixed(2)}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={<Text style={styles.emptyText}>No se encontraron productos.</Text>}
          />
        </View>

        {/* Panel del Carrito */}
        <View style={styles.cartContainer}>
          <Text style={styles.cartTitle}>Carrito de Compras</Text>
          <FlatList
            data={cart}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.cartItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cartItemName}>{item.name}</Text>
                  <Text style={styles.cartItemPrice}>
                    ${item.price.toFixed(2)} x {item.quantity}
                  </Text>
                </View>
                <View style={styles.quantityControls}>
                  <TouchableOpacity onPress={() => updateQuantity(item.id, item.quantity - 1)}>
                    <Ionicons name="remove-circle-outline" size={24} color="#E74C3C" />
                  </TouchableOpacity>
                  <Text style={styles.quantityText}>{item.quantity}</Text>
                  <TouchableOpacity onPress={() => updateQuantity(item.id, item.quantity + 1)}>
                    <Ionicons name="add-circle-outline" size={24} color="#2ECC71" />
                  </TouchableOpacity>
                </View>
              </View>
            )}
            ListEmptyComponent={<Text style={styles.emptyText}>El carrito está vacío.</Text>}
          />
          <View style={styles.cartTotalContainer}>
            <Text style={styles.cartTotalText}>Total:</Text>
            <Text style={styles.cartTotalAmount}>${cartTotal.toFixed(2)}</Text>
          </View>
          <TouchableOpacity style={styles.finalizeButton} onPress={finalizeSale}>
            <Text style={styles.finalizeButtonText}>Finalizar Venta</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}


// 3. Pantalla de Historial de Ventas
function SalesHistoryScreen() {
  const { sales } = useAppContext();

  const todaySalesTotal = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return sales
      .filter(sale => new Date(sale.date) >= today)
      .reduce((total, sale) => total + sale.total, 0);
  }, [sales]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Historial de Ventas</Text>
      </View>
      <View style={styles.totalSalesContainer}>
        <Text style={styles.totalSalesText}>Total de Ventas de Hoy:</Text>
        <Text style={styles.totalSalesAmount}>${todaySalesTotal.toFixed(2)}</Text>
      </View>
      <FlatList
        data={sales}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.saleItem}>
            <View>
              <Text style={styles.saleDate}>
                {new Date(item.date).toLocaleDateString('es-MX')} - {new Date(item.date).toLocaleTimeString('es-MX')}
              </Text>
              <Text style={styles.saleItemsCount}>{item.items.length} producto(s)</Text>
            </View>
            <Text style={styles.saleTotal}>${item.total.toFixed(2)}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.emptyText}>No hay ventas registradas.</Text>}
      />
    </SafeAreaView>
  );
}

// 4. Pantalla de Administración de Productos
function ProductManagementScreen() {
    const { products, addProduct, updateProduct, deleteProduct } = useAppContext();
    const [modalVisible, setModalVisible] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [currentProduct, setCurrentProduct] = useState({ id: null, name: '', price: '', barcode: '' });

    const openAddModal = () => {
        setIsEditing(false);
        setCurrentProduct({ id: null, name: '', price: '', barcode: '' });
        setModalVisible(true);
    };

    const openEditModal = (product) => {
        setIsEditing(true);
        setCurrentProduct({ ...product, price: product.price.toString() });
        setModalVisible(true);
    };

    const handleSave = () => {
        const price = parseFloat(currentProduct.price);
        if (!currentProduct.name || isNaN(price) || price <= 0) {
            Alert.alert('Datos inválidos', 'Por favor, completa todos los campos correctamente.');
            return;
        }

        const productData = { ...currentProduct, price };

        if (isEditing) {
            updateProduct(productData);
        } else {
            addProduct(productData);
        }
        setModalVisible(false);
    };
    
    const handleDelete = (productId) => {
        Alert.alert(
            "Confirmar eliminación",
            "¿Estás seguro de que quieres eliminar este producto?",
            [
                { text: "Cancelar", style: "cancel" },
                { text: "Eliminar", style: "destructive", onPress: () => deleteProduct(productId) }
            ]
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalOverlay}>
                    <View style={styles.modalView}>
                        <Text style={styles.modalTitle}>{isEditing ? 'Editar Producto' : 'Agregar Producto'}</Text>
                        <TextInput
                            placeholder="Nombre del producto"
                            style={styles.input}
                            value={currentProduct.name}
                            onChangeText={(text) => setCurrentProduct({ ...currentProduct, name: text })}
                        />
                        <TextInput
                            placeholder="Precio"
                            style={styles.input}
                            value={currentProduct.price}
                            onChangeText={(text) => setCurrentProduct({ ...currentProduct, price: text })}
                            keyboardType="numeric"
                        />
                        <TextInput
                            placeholder="Código de barras (opcional)"
                            style={styles.input}
                            value={currentProduct.barcode}
                            onChangeText={(text) => setCurrentProduct({ ...currentProduct, barcode: text })}
                            keyboardType="numeric"
                        />
                        <View style={styles.modalButtons}>
                            <TouchableOpacity style={[styles.button, styles.buttonClose]} onPress={() => setModalVisible(false)}>
                                <Text style={styles.buttonText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.button, styles.buttonSave]} onPress={handleSave}>
                                <Text style={styles.buttonText}>Guardar</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
            
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Administrar Productos</Text>
              <TouchableOpacity onPress={openAddModal}>
                  <Ionicons name="add-circle" size={32} color="#4A90E2" />
              </TouchableOpacity>
            </View>
            <FlatList
                data={products}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <View style={styles.productManagementItem}>
                        <View>
                            <Text style={styles.productName}>{item.name}</Text>
                            <Text style={styles.productPrice}>${item.price.toFixed(2)} - {item.barcode || 'Sin código'}</Text>
                        </View>
                        <View style={styles.productActions}>
                            <TouchableOpacity onPress={() => openEditModal(item)}>
                                <Ionicons name="create-outline" size={24} color="#F5A623" />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDelete(item.id)}>
                                <Ionicons name="trash-outline" size={24} color="#D0021B" />
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            />
        </SafeAreaView>
    );
}


// --- NAVEGACIÓN DE LA APP ---
const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

function MainAppTabs() {
  const { logout } = useAppContext();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'POS') {
            iconName = focused ? 'cash' : 'cash-outline';
          } else if (route.name === 'Historial') {
            iconName = focused ? 'receipt' : 'receipt-outline';
          } else if (route.name === 'Productos') {
            iconName = focused ? 'list-circle' : 'list-circle-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#4A90E2',
        tabBarInactiveTintColor: 'gray',
        headerRight: () => (
            <TouchableOpacity onPress={logout} style={{ marginRight: 15 }}>
                <Ionicons name="log-out-outline" size={28} color="#D0021B" />
            </TouchableOpacity>
        )
      })}
    >
      <Tab.Screen name="POS" component={POSScreen} options={{ title: 'Punto de Venta', headerShown: false }} />
      <Tab.Screen name="Historial" component={SalesHistoryScreen} options={{ headerShown: false }} />
      <Tab.Screen name="Productos" component={ProductManagementScreen} options={{ headerShown: false }} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <AppProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="MainApp" component={MainAppTabs} />
        </Stack.Navigator>
      </NavigationContainer>
    </AppProvider>
  );
}


// --- ESTILOS ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loginContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#333',
    marginVertical: 20,
  },
  input: {
    width: '100%',
    height: 50,
    backgroundColor: '#f1f1f1',
    borderRadius: 8,
    paddingHorizontal: 15,
    fontSize: 16,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  button: {
    width: '100%',
    height: 50,
    backgroundColor: '#4A90E2',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  posContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#ddd'
  },
  searchInput: {
    flex: 1,
    height: 45,
    fontSize: 16,
  },
  productItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    borderRadius: 8,
    marginBottom: 5,
  },
  productName: {
    fontSize: 16,
    fontWeight: '500',
  },
  productPrice: {
    fontSize: 16,
    color: '#007bff',
  },
  cartContainer: {
    flex: 0.8,
    backgroundColor: '#fff',
    padding: 10,
    borderLeftWidth: 1,
    borderLeftColor: '#ddd',
  },
  cartTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  cartItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  cartItemName: {
    fontSize: 15,
  },
  cartItemPrice: {
    fontSize: 13,
    color: '#666',
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quantityText: {
    marginHorizontal: 10,
    fontSize: 16,
    fontWeight: 'bold',
  },
  cartTotalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#ccc',
  },
  cartTotalText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  cartTotalAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#28a745',
  },
  finalizeButton: {
    backgroundColor: '#28a745',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  finalizeButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 20,
    color: '#888',
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  totalSalesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#E3F2FD',
    margin: 10,
    borderRadius: 8,
  },
  totalSalesText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  totalSalesAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E88E5',
  },
  saleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    marginHorizontal: 10,
    borderRadius: 8,
    marginBottom: 5,
  },
  saleDate: {
    fontSize: 16,
  },
  saleItemsCount: {
    fontSize: 14,
    color: '#777',
  },
  saleTotal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#28a745',
  },
  productManagementItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    marginHorizontal: 10,
    borderRadius: 8,
    marginBottom: 5,
  },
  productActions: {
    flexDirection: 'row',
    width: 60,
    justifyContent: 'space-between',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalView: {
    margin: 20,
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 35,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    width: '90%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 20,
  },
  buttonClose: {
    backgroundColor: '#ccc',
    flex: 1,
    marginRight: 10,
  },
  buttonSave: {
    backgroundColor: '#4A90E2',
    flex: 1,
  },
  closeScannerButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
  },
});
